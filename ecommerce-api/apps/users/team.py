"""Equipo de la tienda: el Administrador da de alta al personal y les asigna rol."""
from django.contrib.auth.models import Group
from django.db import transaction
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.core.permissions import ModelPermissions, require_perm

from .models import User
from .roles import STAFF_ROLES, Role
from .serializers import check_password_strength
from .services import _group, create_staff_member


def staff_role(user):
    """El rol de personal de una cuenta (o None si no tiene)."""
    names = {g.name for g in user.groups.all()}
    return next((r for r in STAFF_ROLES if r in names), None)


def other_active_admins(exclude_pk):
    return User.objects.filter(is_active=True, groups__name=Role.ADMIN).exclude(pk=exclude_pk).exists()


def revoke_sessions(user):
    """Invalida los refresh tokens del usuario (cierra sus sesiones)."""
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


class TeamMemberSerializer(serializers.ModelSerializer):
    role = serializers.ChoiceField(choices=STAFF_ROLES, write_only=True)
    password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)

    class Meta:
        model = User
        fields = ("id", "email", "first_name", "last_name", "phone", "is_active", "last_login", "role", "password")
        read_only_fields = ("id", "last_login")
        extra_kwargs = {"email": {"validators": []}}  # la unicidad se revisa sin distinguir mayúsculas

    def validate_email(self, value):
        value = value.strip().lower()
        if self.instance is not None:
            if value != self.instance.email:
                raise serializers.ValidationError("El correo no se puede cambiar.")
        elif User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Ya existe una cuenta con este correo.")
        return value

    def validate(self, attrs):
        instance = self.instance
        if instance is None:
            if not attrs.get("password"):
                raise serializers.ValidationError({"password": "Escribe una contraseña inicial."})
            check_password_strength(attrs["password"])
            return attrs

        attrs.pop("password", None)  # la contraseña se cambia con set-password
        current = staff_role(instance)
        role = attrs.get("role", current)
        active = attrs.get("is_active", instance.is_active)
        if instance.pk == self.context["request"].user.pk and (not active or role != current):
            raise serializers.ValidationError(
                "No puedes desactivarte ni cambiar tu propio rol. Pídeselo a otro administrador."
            )
        if current == Role.ADMIN and (not active or role != Role.ADMIN) and not other_active_admins(instance.pk):
            raise serializers.ValidationError("Debe quedar al menos un administrador activo.")
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        is_active = validated_data.pop("is_active", True)
        user = create_staff_member(
            email=validated_data.pop("email"), password=validated_data.pop("password"),
            role=validated_data.pop("role"), **validated_data,
        )
        if not is_active:
            user.is_active = False
            user.save(update_fields=["is_active", "updated_at"])
        return user

    @transaction.atomic
    def update(self, instance, validated_data):
        role = validated_data.pop("role", None)
        was_active = instance.is_active
        instance = super().update(instance, validated_data)
        if role and role != staff_role(instance):
            instance.groups.remove(*Group.objects.filter(name__in=STAFF_ROLES))
            instance.groups.add(_group(role))
        if was_active and not instance.is_active:
            revoke_sessions(instance)
        return instance

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["role"] = staff_role(instance)
        return data


class TeamViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin, viewsets.GenericViewSet,
):
    """/api/auth/admin/team/ : solo personal de la tienda (los clientes no aparecen)."""

    queryset = (
        User.objects.filter(groups__name__in=STAFF_ROLES).distinct()
        .prefetch_related("groups").order_by("first_name", "email")
    )
    serializer_class = TeamMemberSerializer
    permission_classes = [ModelPermissions]
    pagination_class = None
    http_method_names = ["get", "post", "patch", "head", "options"]

    @action(detail=True, methods=["post"], url_path="set-password",
            permission_classes=[require_perm("users.change_user")])
    def set_password(self, request, pk=None):
        user = self.get_object()
        password = request.data.get("password", "")
        if not password:
            raise ValidationError({"password": ["Escribe la nueva contraseña."]})
        check_password_strength(password, user)
        user.set_password(password)
        user.save(update_fields=["password", "updated_at"])
        revoke_sessions(user)
        return Response(status=204)
