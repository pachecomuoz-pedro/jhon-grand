"""Funciones para crear cada tipo de persona de forma consistente.

Usa siempre estas funciones (en la API, en el admin, en scripts) en lugar de crear
usuario, grupo y perfil a mano, para que ninguna pieza se quede a medias.
"""
from django.contrib.auth.models import Group
from django.db import transaction
from django.utils import timezone

from .models import CourierProfile, CustomerProfile, User
from .roles import STAFF_ROLES, Role


def _group(role):
    group, _ = Group.objects.get_or_create(name=role)
    return group


@transaction.atomic
def ensure_customer(user):
    """Convierte a un usuario existente en cliente (rol + perfil). Es idempotente."""
    user.groups.add(_group(Role.CUSTOMER))
    profile, _ = CustomerProfile.objects.get_or_create(user=user, defaults={"email_verified_at": timezone.now()})
    return profile


@transaction.atomic
def register_customer(*, email, password=None, accepts_marketing=False, pending=False, email_verified=None, **extra_fields):
    """Alta de un comprador (con contraseña, o sin ella si entra con Google).

    `accepts_marketing` es un consentimiento explícito: solo es True si el cliente lo marcó.
    `pending=True` (tienda que aprueba clientes): nace «pendiente» y con el correo sin verificar;
    si no, nace aprobado y verificado (cuentas del panel, tiendas abiertas). `email_verified`
    fuerza el valor (Google ya verificó el correo).
    """
    user = User.objects.create_user(email, password, **extra_fields)
    profile = ensure_customer(user)
    fields = ["updated_at"]
    if accepts_marketing:
        profile.accepts_marketing = True
        fields.append("accepts_marketing")
    verified = (not pending) if email_verified is None else email_verified
    profile.email_verified_at = timezone.now() if verified else None
    fields.append("email_verified_at")
    if pending:
        profile.approval_status = CustomerProfile.Approval.PENDING
        fields.append("approval_status")
    profile.save(update_fields=fields)
    return user


@transaction.atomic
def create_staff_member(*, email, password, role, **extra_fields):
    """Alta de personal de la tienda: Administrador, Encargado de catálogo o de pedidos."""
    if role not in STAFF_ROLES:
        raise ValueError(
            f"'{role}' no es un rol de personal. Opciones: {', '.join(STAFF_ROLES)}."
        )
    user = User.objects.create_user(email, password, **extra_fields)
    user.groups.add(_group(role))
    return user


@transaction.atomic
def create_courier(*, email, password, **profile_fields):
    """Alta de un transportista (rol + perfil de transportista)."""
    phone = profile_fields.pop("phone", "")
    first_name = profile_fields.pop("first_name", "")
    last_name = profile_fields.pop("last_name", "")
    user = User.objects.create_user(
        email, password, phone=phone, first_name=first_name, last_name=last_name
    )
    user.groups.add(_group(Role.COURIER))
    CourierProfile.objects.create(user=user, **profile_fields)
    return user
