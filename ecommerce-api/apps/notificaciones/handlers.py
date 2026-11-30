"""Escuchan los eventos de pedidos y pagos y avisan al cliente (campana en la web + correo).

Reglas:
- Todo se ejecuta ya confirmada la transacción (las señales se mandan con on_commit).
- Un error aquí NUNCA debe afectar al pedido ni al pago: se registra y se sigue.
- Campana: se avisa de cada cambio. Correo: solo de lo importante, para no saturar.
"""
import logging
from decimal import Decimal

from apps.catalogo.models import ProductVariant
from apps.pedidos.models import Order
from apps.tienda.models import ConfiguracionTienda

from . import services
from .emails import money, send_branded_email
from .models import Notification

log = logging.getLogger(__name__)
K = Notification.Kind
S = Order.Status


def _safe(fn):
    def wrapper(sender=None, **kwargs):
        try:
            fn(**kwargs)
        except Exception:  # noqa: BLE001
            log.exception("Fallo al notificar (%s)", fn.__name__)

    wrapper.__name__ = fn.__name__
    return wrapper


def _fresh(order):
    return Order.objects.prefetch_related("items").select_related("customer").get(pk=order.pk)


def _order_link(order):
    return f"/cuenta/pedidos/{order.number}"


@_safe
def on_order_placed(order, **kwargs):
    order = _fresh(order)
    card = order.payment_method == Order.PaymentMethod.CARD
    total = money(order.total, ConfiguracionTienda.load().currency)
    if card:
        body = f"Total {total}. Completa el pago con tarjeta para confirmarlo."
        link = f"/checkout/pago/{order.number}"
    else:
        body = f"Total {total}. La tienda lo confirmará pronto."
        link = _order_link(order)
    services.notify(order.customer, K.ORDER, f"Recibimos tu pedido {order.number}", body, link=link)
    greeting = f" {order.customer.first_name}" if order.customer.first_name else ""
    if not card:  # con tarjeta, el correo de confirmación sale cuando se recibe el pago
        send_branded_email(
            order.customer_email, f"Recibimos tu pedido {order.number}", "¡Gracias por tu compra!",
            [f"Hola{greeting}, recibimos tu pedido y lo estamos revisando. "
             "Te avisaremos cada vez que cambie su estado."],
            order=order, cta_label="Ver mi pedido", cta_path=_order_link(order),
        )


@_safe
def on_order_paid(order, **kwargs):
    order = _fresh(order)
    card = order.payment_method == Order.PaymentMethod.CARD
    services.notify(
        order.customer, K.PAYMENT, f"Pago recibido · pedido {order.number}",
        f"Registramos tu pago de {money(order.total, ConfiguracionTienda.load().currency)}.",
        link=_order_link(order),
    )
    if card:
        send_branded_email(
            order.customer_email, f"Pago recibido · pedido {order.number}", "¡Recibimos tu pago!",
            ["Tu pedido está confirmado y pagado. Te avisaremos cuando avance."],
            order=order, cta_label="Ver mi pedido", cta_path=_order_link(order),
        )


def _status_copy(order, new_status):
    """(título, mensaje, ¿también por correo?) para cada estado, o None si no se avisa."""
    n = order.number
    pickup = order.fulfillment == Order.Fulfillment.PICKUP
    if new_status == S.CONFIRMED:
        return f"Pedido {n} confirmado", "Ya confirmamos tu pedido y pronto lo prepararemos.", True
    if new_status == S.PREPARING:
        return f"Preparando tu pedido {n}", "Estamos preparando tu pedido.", False
    if new_status == S.READY:
        if pickup:
            return f"Tu pedido {n} está listo para recoger", "Ya puedes pasar por él a la tienda.", True
        return f"Tu pedido {n} está listo", "En breve saldrá a su destino.", False
    if new_status == S.SHIPPED:
        return f"Tu pedido {n} va en camino", "Tu pedido salió de la tienda y va hacia ti.", True
    if new_status == S.DELIVERED:
        return f"Pedido {n} entregado", "¡Gracias por tu compra! Esperamos verte pronto.", True
    if new_status == S.CANCELLED:
        extra = ""
        if order.payment_status in (Order.PaymentStatus.PAID, Order.PaymentStatus.REFUNDED):
            extra = " Si ya habías pagado, te devolveremos el importe."
        return f"Pedido {n} cancelado", "Tu pedido fue cancelado." + extra, True
    return None


@_safe
def on_order_status_changed(order, new_status, **kwargs):
    order = _fresh(order)
    copy = _status_copy(order, new_status)
    if copy is None:
        return
    title, body, by_email = copy
    services.notify(order.customer, K.ORDER, title, body, link=_order_link(order))
    if by_email:
        send_branded_email(
            order.customer_email, title, title, [body], order=order,
            cta_label="Ver mi pedido", cta_path=_order_link(order),
        )


@_safe
def on_payment_refunded(payment, refund, **kwargs):
    order = _fresh(payment.order)
    amount = money(Decimal(refund.amount), payment.currency)
    title = f"Reembolso de {amount}"
    body = (
        f"Devolvimos {amount} del pedido {order.number} a tu tarjeta. "
        "Puede tardar unos días hábiles en reflejarse en tu estado de cuenta."
    )
    services.notify(order.customer, K.PAYMENT, title, body, link=_order_link(order))
    send_branded_email(
        order.customer_email, title, title, [body], order=None,
        cta_label="Ver mi pedido", cta_path=_order_link(order),
    )


# --------------------------------------------------------------------------- #
# Inventario (solo personal)
# --------------------------------------------------------------------------- #


def staff_recipients():
    """Cuentas activas del personal de la tienda (las que entran al panel)."""
    from apps.users.models import User
    from apps.users.roles import STAFF_ROLES

    return User.objects.filter(is_active=True, groups__name__in=STAFF_ROLES).distinct()


@_safe
def on_stock_changed(variant_id, old_stock, new_stock, **_):
    """Avisa al personal solo cuando una variante CRUZA el umbral (no en cada venta)."""
    if new_stock >= old_stock:
        return
    variant = ProductVariant.objects.select_related("product").filter(pk=variant_id).first()
    if variant is None or not (variant.track_inventory and variant.is_active and variant.product.is_active):
        return
    threshold = ConfiguracionTienda.load().low_stock_threshold
    name = variant.product.name + (f" ({variant.label})" if variant.options else "")
    if new_stock <= 0 < old_stock:
        title, body = f"Agotado: {name}", "Ya no quedan existencias. Reabastece para seguir vendiéndolo."
    elif 0 < new_stock <= threshold < old_stock:
        title = f"Poco stock: {name}"
        body = f"Quedan {new_stock} (aviso configurado en {threshold})."
    else:
        return
    link = "/admin/inventario"
    for user in staff_recipients():
        services.notify(user, K.STOCK, title, body, link=link)
