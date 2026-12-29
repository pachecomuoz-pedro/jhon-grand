"""Correos de pedidos y pagos, con la marca de la tienda (logo y color principal).

Son correos transaccionales (avisan de algo que el cliente hizo), por eso se envían aunque
no haya aceptado promociones. Un fallo del servidor de correo nunca debe romper la compra:
se registra en el log y ya.
"""
import logging
import threading
from decimal import Decimal
from urllib.parse import urljoin

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string

from apps.tienda.models import ConfiguracionTienda

log = logging.getLogger(__name__)


def money(amount, currency):
    return f"${Decimal(amount):,.2f} {currency}"


def front_url(path=""):
    base = settings.FRONTEND_URL.rstrip("/") + "/"
    return urljoin(base, path.lstrip("/"))


def format_address(addr):
    if not addr:
        return ""
    street = " ".join(p for p in (addr.get("street"), addr.get("exterior_number")) if p)
    if addr.get("interior_number"):
        street += f" int. {addr['interior_number']}"
    place = ", ".join(p for p in (addr.get("neighborhood"), addr.get("city"), addr.get("state")) if p)
    cp = f"C.P. {addr['postal_code']}" if addr.get("postal_code") else ""
    return ", ".join(p for p in (street, place, cp) if p)


def build_order_context(order, store):
    cur = store.currency
    items = [
        {
            "name": i.product_name, "variant": i.variant_label, "quantity": i.quantity,
            "unit_price": money(i.unit_price, cur),
            "line_total": "GRATIS" if i.is_gift else money(i.line_total, cur),
        }
        for i in order.items.all()
    ]
    shipping = "Gratis" if order.shipping_cost == 0 else money(order.shipping_cost, cur)
    details = [("Pedido", order.number), ("Pago", order.get_payment_method_display())]
    if order.fulfillment == order.Fulfillment.DELIVERY:
        details.append(("Entrega", format_address(order.shipping_address) or "Envío a domicilio"))
    else:
        details.append(("Entrega", f"Recoger en tienda{': ' + store.address if store.address else ''}"))
    discount = None
    if order.discount_amount > 0:
        label = " + ".join(x for x in (order.price_discount_name, order.discount_name) if x) or "Descuento"
        discount = {"label": label, "amount": "-" + money(order.discount_amount, cur)}
    return {
        "items": items, "subtotal": money(order.subtotal, cur), "discount": discount, "shipping": shipping,
        "total": money(order.total, cur), "details": details,
    }


def _plain_text(ctx):
    lines = [ctx["heading"], ""]
    lines += ctx["paragraphs"]
    if ctx.get("items"):
        lines.append("")
        for it in ctx["items"]:
            label = f"{it['name']} ({it['variant']})" if it["variant"] else it["name"]
            lines.append(f"- {label}: {it['quantity']} × {it['unit_price']} = {it['line_total']}")
        lines += ["", f"Subtotal: {ctx['subtotal']}"]
        if ctx.get("discount"):
            lines.append(f"{ctx['discount']['label']}: {ctx['discount']['amount']}")
        lines += [f"Envío: {ctx['shipping']}", f"Total: {ctx['total']}"]
    if ctx.get("details"):
        lines.append("")
        lines += [f"{k}: {v}" for k, v in ctx["details"]]
    if ctx.get("cta_url"):
        lines += ["", f"{ctx['cta_label']}: {ctx['cta_url']}"]
    lines += ["", ctx["store_name"]]
    return "\n".join(lines)


def _safe_send(message):
    try:
        message.send()
    except Exception:  # noqa: BLE001 - el correo nunca debe romper la operación del cliente
        log.exception("No se pudo enviar el correo «%s» a %s", message.subject, message.to)


def send_branded_email(to, subject, heading, paragraphs, *, order=None, cta_label="", cta_path=""):
    """Arma y envía un correo con la marca de la tienda. Si hay `order`, incluye su resumen."""
    if not to:
        return
    store = ConfiguracionTienda.load()
    logo = store.logo.url if store.logo else ""
    ctx = {
        "store_name": store.name, "primary": store.primary_color,
        "logo_url": front_url(logo) if logo else "",
        "contact": store.contact_email or store.contact_phone,
        "heading": heading, "paragraphs": paragraphs,
        "cta_label": cta_label, "cta_url": front_url(cta_path) if cta_path else "",
    }
    ctx["footer_note"] = "Recibes este correo porque tienes una cuenta o una solicitud en nuestra tienda."
    if order is not None:
        ctx.update(build_order_context(order, store))
        ctx["footer_note"] = "Recibes este correo porque hiciste un pedido en nuestra tienda."
    message = EmailMultiAlternatives(
        subject=f"{subject} · {store.name}".replace("\n", " "),
        body=_plain_text(ctx),
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[to],
    )
    message.attach_alternative(render_to_string("notificaciones/email.html", ctx), "text/html")
    if getattr(settings, "NOTIFY_EMAIL_ASYNC", False):
        threading.Thread(target=_safe_send, args=(message,), daemon=True).start()
    else:
        _safe_send(message)
