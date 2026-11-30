"""Recordatorio de carrito abandonado.

Un carrito cuenta como abandonado cuando lleva `abandoned_cart_hours` sin cambios. Se envía UN solo
correo por abandono: si el cliente vuelve a mover el carrito, el aviso se rearma. Solo se escribe a
quienes aceptaron promociones (es un correo comercial, no transaccional) y nunca a carritos con más
de `MAX_AGE_DAYS` días, para no sorprender a nadie cuando el módulo se enciende por primera vez.
"""
import logging
from datetime import timedelta

from django.db.models import Max
from django.utils import timezone

from apps.notificaciones.emails import money, send_branded_email
from apps.tienda.models import ConfiguracionTienda

from .models import Cart

log = logging.getLogger(__name__)

MAX_AGE_DAYS = 14


def _available_lines(cart):
    """Artículos que todavía se pueden comprar: (nombre, variante, cantidad, precio unitario)."""
    lines = []
    for item in cart.items.select_related("variant__product"):
        v = item.variant
        if not (v.is_active and v.product.is_active and v.in_stock):
            continue
        qty = min(item.quantity, v.stock) if v.track_inventory else item.quantity
        label = " / ".join(str(x) for x in v.options.values())
        lines.append((v.product.name, label, qty, v.price))
    return lines


def pending_carts(now=None):
    now = now or timezone.now()
    config = ConfiguracionTienda.load()
    qs = (
        Cart.objects.filter(items__isnull=False, user__is_active=True, user__customer_profile__accepts_marketing=True)
        .exclude(user__email="")
        .annotate(last_change=Max("items__updated_at"))
        .filter(
            last_change__lt=now - timedelta(hours=config.abandoned_cart_hours),
            last_change__gte=now - timedelta(days=MAX_AGE_DAYS),
        )
        .select_related("user")
    )
    # Ya avisado y sin cambios desde entonces → no se repite.
    return [c for c in qs if c.abandoned_notified_at is None or c.abandoned_notified_at < c.last_change]


def send_abandoned_reminders(now=None, dry_run=False):
    """Envía los recordatorios pendientes. Devuelve cuántos se enviaron (o se enviarían con dry_run)."""
    config = ConfiguracionTienda.load()
    if not config.enable_abandoned_cart:
        return 0
    now = now or timezone.now()
    sent = 0
    for cart in pending_carts(now):
        lines = _available_lines(cart)
        if not lines:
            continue
        if not dry_run:
            cur = config.currency
            total = sum(price * qty for _, _, qty, price in lines)
            body = [
                f"• {name}{f' ({label})' if label else ''} × {qty} — {money(price * qty, cur)}"
                for name, label, qty, price in lines
            ]
            name = cart.user.first_name or "hola"
            send_branded_email(
                cart.user.email,
                "Tu carrito te está esperando",
                f"¡{name.capitalize()}, dejaste algo en tu carrito!",
                ["Todavía tienes estos productos reservados en tu carrito:", *body,
                 f"Subtotal: {money(total, cur)}. Los precios y existencias se confirman al finalizar la compra."],
                cta_label="Volver a mi carrito", cta_path="/carrito",
            )
            Cart.objects.filter(pk=cart.pk).update(abandoned_notified_at=now)
        sent += 1
    return sent
