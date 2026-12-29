from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from apps.tienda.models import ConfiguracionTienda

from .applications import DOC_KIND_KEYS, normalize_rfc, submit_application, validate_document
from .models import ESTABLISHMENT_CHOICES, Address, CustomerProfile, User, credit_options, phone_validator
from .services import ensure_customer, register_customer


def check_password_strength(password, user=None):
    try:
        validate_password(password, user)
    except DjangoValidationError as e:
        raise serializers.ValidationError(list(e.messages))


class UserSerializer(serializers.ModelSerializer):
    roles = serializers.SerializerMethodField()
    # Solo los clientes tienen perfil: para el personal el valor es null.
    accepts_marketing = serializers.BooleanField(source="customer_profile.accepts_marketing", required=False)
    # Plazos de crédito que el cliente puede usar al pagar (vacío = sin crédito; el personal no tiene).
    credit_options = serializers.SerializerMethodField()
    # Alta B2B (solo clientes): pending | approved | rejected, motivo del rechazo y si ya puede comprar.
    account = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ("id", "email", "first_name", "last_name", "phone", "roles", "accepts_marketing", "credit_options", "account")
        read_only_fields = ("id", "email")

    def get_account(self, obj):
        profile = CustomerProfile.objects.filter(user=obj).first()
        if profile is None:
            return None
        return {
            "status": profile.approval_status,
            "rejection_reason": profile.rejection_reason,
            "email_verified": profile.email_verified_at is not None,
            "can_buy": profile.can_buy,
            "has_documents": profile.documents.count() == len(DOC_KIND_KEYS),
        }

    def get_credit_options(self, obj):
        profile = CustomerProfile.objects.filter(user=obj).first()
        return credit_options(profile.credit_days) if profile else []

    def get_roles(self, obj):
        return obj.role_names

    def update(self, instance, validated_data):
        profile_data = validated_data.pop("customer_profile", {})
        instance = super().update(instance, validated_data)
        if "accepts_marketing" in profile_data:
            profile = CustomerProfile.objects.filter(user=instance).first()
            if profile is not None:  # el personal no tiene perfil de cliente
                profile.accepts_marketing = profile_data["accepts_marketing"]
                profile.save(update_fields=["accepts_marketing", "updated_at"])
                instance.customer_profile = profile  # que la respuesta muestre el valor nuevo
        return instance


class LoginSerializer(TokenObtainPairSerializer):
    """Login con correo y contraseña. Devuelve access, refresh y los datos del usuario."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["roles"] = user.role_names  # informativo para la interfaz
        return token

    def validate(self, attrs):
        attrs[self.username_field] = attrs[self.username_field].strip().lower()
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data


def as_drf_error(exc):
    """Convierte la ValidationError de Django (servicios) en la de DRF."""
    if hasattr(exc, "error_dict"):
        return serializers.ValidationError({k: [m for e in v for m in e.messages] for k, v in exc.error_dict.items()})
    return serializers.ValidationError(exc.messages)


ADDRESS_FIELDS = ("street", "exterior_number", "interior_number", "neighborhood", "city", "state", "postal_code", "references")


class ApplicationFieldsMixin(serializers.Serializer):
    """Datos que pide una tienda que aprueba clientes: negocio, dirección de entrega y 5 documentos."""

    business_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    tax_id = serializers.CharField(max_length=13, required=False, allow_blank=True)
    establishment_type = serializers.ChoiceField(choices=ESTABLISHMENT_CHOICES, required=False, allow_blank=True)
    street = serializers.CharField(max_length=200, required=False, allow_blank=True)
    exterior_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    interior_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    neighborhood = serializers.CharField(max_length=120, required=False, allow_blank=True)
    city = serializers.CharField(max_length=120, required=False, allow_blank=True)
    state = serializers.CharField(max_length=120, required=False, allow_blank=True)
    postal_code = serializers.CharField(max_length=10, required=False, allow_blank=True)
    references = serializers.CharField(max_length=255, required=False, allow_blank=True)
    constancia_fiscal = serializers.FileField(required=False)
    comprobante_domicilio = serializers.FileField(required=False)
    identificacion = serializers.FileField(required=False)
    aviso_apertura = serializers.FileField(required=False)
    aviso_funcionamiento = serializers.FileField(required=False)

    def validate_application(self, attrs, *, profile=None, need_address=False):
        """Exige todos los datos; devuelve (datos del negocio, archivos, dirección)."""
        errors = {}
        for f in ("business_name", "tax_id", "establishment_type"):
            if not attrs.get(f, "").strip():
                errors[f] = "Este dato es obligatorio."
        try:
            tax_id = normalize_rfc(attrs.get("tax_id"))
        except DjangoValidationError as e:
            tax_id = ""
            errors.setdefault("tax_id", e.messages[0])
        files = {k: attrs.get(k) for k in DOC_KIND_KEYS}
        have = set(profile.documents.values_list("kind", flat=True)) if profile else set()
        for kind, upload in files.items():
            if upload is None:
                if kind not in have:
                    errors[kind] = "Sube este documento."
                continue
            try:
                validate_document(upload)
            except DjangoValidationError as e:
                errors[kind] = e.messages[0]
        address = None
        if need_address:
            address = {f: attrs.get(f, "").strip() for f in ADDRESS_FIELDS}
            for f in ("street", "exterior_number", "neighborhood", "city", "state", "postal_code"):
                if not address[f]:
                    errors[f] = "Este dato es obligatorio."
            if address["postal_code"] and not (address["postal_code"].isdigit() and len(address["postal_code"]) == 5):
                errors["postal_code"] = "En México el código postal tiene 5 dígitos."
        if errors:
            raise serializers.ValidationError(errors)
        business = {"business_name": attrs["business_name"], "tax_id": tax_id, "establishment_type": attrs["establishment_type"]}
        return business, files, address


class ApplicationSerializer(ApplicationFieldsMixin):
    """Reenvío de la solicitud (rechazada, o de quien entró con Google y aún no sube documentos)."""

    def validate(self, attrs):
        profile = self.context["profile"]
        business, files, _ = self.validate_application(attrs, profile=profile)
        return {**business, "files": files}


class RegisterSerializer(ApplicationFieldsMixin):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    phone = serializers.CharField(
        max_length=20, required=False, allow_blank=True, default="", validators=[phone_validator]
    )
    accepts_marketing = serializers.BooleanField(required=False, default=False)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Ya existe una cuenta con ese correo.")
        return value

    def validate(self, attrs):
        probe = User(email=attrs["email"], first_name=attrs["first_name"], last_name=attrs["last_name"])
        try:
            check_password_strength(attrs["password"], probe)
        except serializers.ValidationError as e:
            raise serializers.ValidationError({"password": e.detail})
        if ConfiguracionTienda.load().require_customer_approval:
            if not attrs.get("phone"):
                raise serializers.ValidationError({"phone": "El teléfono es obligatorio."})
            business, files, address = self.validate_application(attrs, need_address=True)
            attrs["_application"] = {**business, "files": files, "address": address}
        return attrs

    def create(self, validated_data):
        application = validated_data.pop("_application", None)
        core = {k: validated_data[k] for k in ("email", "password", "first_name", "last_name", "phone", "accepts_marketing")}
        if application is None:
            return register_customer(**core)
        with transaction.atomic():
            user = register_customer(pending=True, **core)
            address = {
                "label": "Principal", "recipient_name": user.get_full_name() or user.first_name,
                "phone": user.phone, "country": "MX", **application.pop("address"),
            }
            try:
                submit_application(user.customer_profile, address=address, **application)
            except DjangoValidationError as e:
                raise as_drf_error(e)
        return user


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class GoogleLoginSerializer(serializers.Serializer):
    id_token = serializers.CharField()


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("La contraseña actual no es correcta.")
        return value

    def validate_new_password(self, value):
        check_password_strength(value, self.context["request"].user)
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(attrs["uid"])), is_active=True)
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            user = None
        if user is None or not default_token_generator.check_token(user, attrs["token"]):
            raise serializers.ValidationError("El enlace no es válido o ya expiró.")
        try:
            check_password_strength(attrs["new_password"], user)
        except serializers.ValidationError as e:
            raise serializers.ValidationError({"new_password": e.detail})
        attrs["user"] = user
        return attrs


class AddressSerializer(serializers.ModelSerializer):
    """Direcciones de entrega del cliente autenticado."""

    class Meta:
        model = Address
        fields = (
            "id", "label", "recipient_name", "phone", "street", "exterior_number",
            "interior_number", "neighborhood", "city", "state", "postal_code",
            "country", "references", "latitude", "longitude", "is_default",
        )

    def validate(self, attrs):
        country = attrs.get("country", getattr(self.instance, "country", "MX"))
        postal = attrs.get("postal_code", getattr(self.instance, "postal_code", ""))
        if country == "MX" and not (postal.isdigit() and len(postal) == 5):
            raise serializers.ValidationError({"postal_code": "En México el código postal tiene 5 dígitos."})
        return attrs

    def create(self, validated_data):
        profile = ensure_customer(self.context["request"].user)
        return Address.objects.create(customer=profile, **validated_data)
