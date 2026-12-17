from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import Address, CustomerProfile, User, credit_options, phone_validator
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

    class Meta:
        model = User
        fields = ("id", "email", "first_name", "last_name", "phone", "roles", "accepts_marketing", "credit_options")
        read_only_fields = ("id", "email")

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


class RegisterSerializer(serializers.Serializer):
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
        return attrs

    def create(self, validated_data):
        return register_customer(**validated_data)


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
