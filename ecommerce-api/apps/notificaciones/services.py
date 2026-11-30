"""Reglas de negocio de las notificaciones. Todo lo que crea o cambia avisos pasa por aquí."""
from django.db import transaction
from django.db.models import Exists, OuterRef
from django.utils import timezone

from apps.pedidos.models import Order
from apps.users.models import User
from apps.users.roles import Role

from .models import Campaign, Notification

BATCH = 500


class CampaignError(ValueError):
    """Error de negocio con mensaje legible para quien envía."""


def notify(user, kind, title, body="", *, link="", campaign=None):
    """Crea un aviso para un usuario."""
    return Notification.objects.create(
        user=user, kind=kind, title=title[:120], body=body[:500], link=link[:300], campaign=campaign
    )


def audience_queryset(audience, *, promotional=True, user_ids=None):
    """Usuarios que recibirían un aviso. Solo cuentas activas.

    - all / buyers: clientes (rol Cliente). Si es promoción, solo quienes aceptaron promociones.
    - users: exactamente los elegidos (el personal los escogió a mano, así que no se filtra por promociones).
    """
    if audience == Campaign.Audience.USERS:
        return User.objects.filter(is_active=True, pk__in=list(user_ids or []))
    qs = User.objects.filter(is_active=True, groups__name=Role.CUSTOMER)
    if promotional:
        qs = qs.filter(customer_profile__accepts_marketing=True)
    if audience == Campaign.Audience.BUYERS:
        bought = Order.objects.filter(customer=OuterRef("pk")).exclude(status=Order.Status.CANCELLED)
        qs = qs.filter(Exists(bought))
    elif audience != Campaign.Audience.ALL:
        raise CampaignError("Audiencia no válida.")
    return qs.distinct()


@transaction.atomic
def send_campaign(*, title, body, link="", audience, promotional=True, user_ids=None, by=None):
    """Crea la campaña y una notificación por destinatario."""
    ids = list(audience_queryset(audience, promotional=promotional, user_ids=user_ids).values_list("pk", flat=True))
    if not ids:
        raise CampaignError("No hay clientes en esa audiencia: nadie recibiría el aviso.")
    campaign = Campaign.objects.create(
        title=title, body=body, link=link, audience=audience, promotional=promotional,
        recipients_count=len(ids), created_by=by,
    )
    kind = Notification.Kind.PROMO if promotional else Notification.Kind.SYSTEM
    for start in range(0, len(ids), BATCH):
        Notification.objects.bulk_create(
            [
                Notification(user_id=uid, kind=kind, title=title, body=body, link=link, campaign=campaign)
                for uid in ids[start : start + BATCH]
            ]
        )
    return campaign


def mark_read(user, notification_id):
    updated = Notification.objects.filter(pk=notification_id, user=user, read_at__isnull=True).update(
        read_at=timezone.now()
    )
    return updated


def mark_all_read(user):
    return Notification.objects.filter(user=user, read_at__isnull=True).update(read_at=timezone.now())


def unread_count(user):
    return Notification.objects.filter(user=user, read_at__isnull=True).count()
