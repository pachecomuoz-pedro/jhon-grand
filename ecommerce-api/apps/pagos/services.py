"""Reglas de los pagos con tarjeta.

Principios:
- La tarjeta jamás toca este servidor (Stripe.js la envía directo a Stripe).
- Stripe es la fuente de verdad: antes de guardar un estado, se vuelve a consultar el
  PaymentIntent por su id (no se confía en lo que diga una petición entrante).
- Todo es idempotente: el mismo evento o la misma consulta pueden repetirse sin duplicar nada.
"""
import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.pedidos.models import Order
from apps.pedidos.signals import order_paid
from apps.tienda.models import ConfiguracionTienda

from . import stripe_client as gateway
from .models import Payment, PaymentCustomer, Refund, SavedCard, StripeEvent
from .signals import payment_refunded

log = logging.getLogger(__name__)
CENT = Decimal("0.01")
P = Payment.Status


class PaymentError(ValueError):
    """Error de negocio con mensajes legibles para el cliente."""

    def __init__(self, messages, code=None):
        self.messages = [messages] if isinstance(messages, str) else list(messages)
        self.code = code
        super().__init__(" ".join(self.messages))


def to_cents(amount):
    return int((Decimal(amount) * 100).quantize(Decimal("1")))


def from_cents(cents):
    return (Decimal(cents or 0) / 100).quantize(CENT)


def _call(fn, *args, **kwargs):
    """Llama a Stripe convirtiendo sus errores en PaymentError con un mensaje claro."""
    try:
        return fn(*args, **kwargs)
    except gateway.StripeUnavailable as e:
        raise PaymentError(str(e))
    except Exception as e:  # noqa: BLE001 - se re-lanza si no es de Stripe
        if type(e).__module__.startswith("stripe"):
            log.warning("Error de Stripe: %s", e)
            message = getattr(e, "user_message", None) or "No se pudo comunicar con el procesador de pagos. Intenta de nuevo."
            raise PaymentError(message, code=getattr(e, "code", None))
        raise


# --------------------------------------------------------------------------- #
# Clientes y tarjetas guardadas
# --------------------------------------------------------------------------- #


def ensure_customer(user):
    customer = PaymentCustomer.objects.filter(user=user).first()
    if customer:
        return customer
    data = _call(gateway.create_customer, email=user.email, name=user.get_full_name(), metadata={"user_id": str(user.pk)})
    customer, _ = PaymentCustomer.objects.get_or_create(user=user, defaults={"stripe_customer_id": data["id"]})
    return customer


def create_setup_intent(user):
    """Para guardar una tarjeta sin cobrar: el front confirma el SetupIntent con Stripe.js."""
    customer = ensure_customer(user)
    intent = _call(gateway.create_setup_intent, customer_id=customer.stripe_customer_id)
    return {"client_secret": intent["client_secret"]}


def save_card_from_stripe(user, payment_method_id, *, make_default=False):
    """Registra una tarjeta que el cliente ya confirmó en Stripe (solo datos no sensibles)."""
    pm = _call(gateway.retrieve_payment_method, payment_method_id)
    customer = PaymentCustomer.objects.filter(user=user).first()
    if customer is None or pm.get("customer") != customer.stripe_customer_id:
        raise PaymentError("Esta tarjeta no pertenece a tu cuenta.")
    card = pm.get("card") or {}
    if pm.get("type") != "card" or not card:
        raise PaymentError("Solo se aceptan tarjetas.")

    fingerprint = card.get("fingerprint") or ""
    if fingerprint:
        same = SavedCard.objects.filter(user=user, fingerprint=fingerprint, is_active=True).exclude(
            stripe_payment_method_id=payment_method_id
        ).first()
        if same:  # la misma tarjeta física ya está guardada: no se duplica
            try:
                _call(gateway.detach_payment_method, payment_method_id)
            except PaymentError:
                log.warning("No se pudo desvincular el duplicado %s", payment_method_id)
            if make_default and not same.is_default:
                same.is_default = True
                same.save()
            return same

    obj, _ = SavedCard.objects.update_or_create(
        stripe_payment_method_id=payment_method_id,
        defaults=dict(
            user=user, brand=card.get("brand") or "", last4=card.get("last4") or "",
            exp_month=card.get("exp_month") or 0, exp_year=card.get("exp_year") or 0,
            funding=card.get("funding") or "", fingerprint=fingerprint, is_active=True,
        ),
    )
    if make_default and not obj.is_default:
        obj.is_default = True
        obj.save()
    return obj


@transaction.atomic
def set_default_card(card):
    card.is_default = True
    card.save()
    return card


def remove_card(card):
    try:
        _call(gateway.detach_payment_method, card.stripe_payment_method_id)
    except PaymentError as e:  # si ya estaba desvinculada en Stripe, igual se quita aquí
        log.warning("Al desvincular %s: %s", card.stripe_payment_method_id, e)
    with transaction.atomic():
        was_default = card.is_default
        card.is_active = False
        card.save()
        if was_default:
            nxt = SavedCard.objects.filter(user=card.user, is_active=True).exclude(pk=card.pk).first()
            if nxt:
                nxt.is_default = True
                nxt.save()


# --------------------------------------------------------------------------- #
# Cobro de un pedido
# --------------------------------------------------------------------------- #


def map_status(intent):
    status = intent.get("status")
    if status == "succeeded":
        return P.SUCCEEDED
    if status == "processing":
        return P.PROCESSING
    if status in ("requires_action", "requires_confirmation"):
        return P.REQUIRES_ACTION
    if status == "canceled":
        return P.CANCELED
    return P.FAILED if intent.get("last_payment_error") else P.REQUIRES_PAYMENT_METHOD


def start_payment(user, order, *, saved_card=None, save_card=False):
    """Crea el cobro del pedido. Devuelve (payment, client_secret).

    - Tarjeta nueva: el front confirma con Stripe.js usando el client_secret.
    - Tarjeta guardada: se intenta cobrar de inmediato (puede pedir verificación 3D Secure).
    """
    order = Order.objects.get(pk=order.pk)
    if order.customer_id != user.pk:
        raise PaymentError("Este pedido no es tuyo.")
    if order.payment_method != Order.PaymentMethod.CARD:
        raise PaymentError("Este pedido no es para pagar con tarjeta.")
    if order.status != Order.Status.PENDING:
        raise PaymentError("Este pedido ya no admite pago.")
    if order.payment_status == Order.PaymentStatus.PAID:
        raise PaymentError("Este pedido ya está pagado.")
    if saved_card is not None:
        if saved_card.user_id != user.pk or not saved_card.is_active:
            raise PaymentError("Elige una tarjeta válida.")
        if saved_card.is_expired:
            raise PaymentError("Esta tarjeta está vencida.")

    # Un solo intento abierto por pedido: se cierran los anteriores.
    for old in order.payments.filter(status__in=Payment.OPEN_STATUSES):
        if old.status == P.PROCESSING:
            raise PaymentError("Tu pago anterior todavía se está procesando. Espera un momento.")
        try:
            _call(gateway.cancel_payment_intent, old.stripe_payment_intent_id)
        except PaymentError:
            synced = sync_payment(old.stripe_payment_intent_id)  # quizá se alcanzó a pagar
            if synced and synced.status in Payment.PAID_STATUSES:
                raise PaymentError("Este pedido ya está pagado.")
            continue
        old.status = P.CANCELED
        old.save(update_fields=["status", "updated_at"])

    customer = ensure_customer(user)
    currency = ConfiguracionTienda.load().currency
    params = dict(
        amount=to_cents(order.total), currency=currency.lower(), customer=customer.stripe_customer_id,
        automatic_payment_methods={"enabled": True, "allow_redirects": "never"},
        description=f"Pedido {order.number}", receipt_email=order.customer_email,
        metadata={
            "order_number": order.number, "order_id": str(order.pk), "user_id": str(user.pk),
            "save_card": "1" if (save_card and saved_card is None) else "0",
        },
    )
    if saved_card is not None:
        params.update(payment_method=saved_card.stripe_payment_method_id, confirm=True)
    elif save_card:
        params["setup_future_usage"] = "on_session"

    intent = _call(gateway.create_payment_intent, **params)
    payment = Payment.objects.create(
        order=order, user=user, stripe_payment_intent_id=intent["id"], amount=order.total,
        currency=currency, status=map_status(intent), saved_card=saved_card,
    )
    if saved_card is not None:
        payment = sync_payment(intent["id"]) or payment
    return payment, intent.get("client_secret")


def sync_payment(intent_id):
    """Trae el estado real del cobro desde Stripe y lo refleja en Payment y en el pedido."""
    payment = Payment.objects.filter(stripe_payment_intent_id=intent_id).first()
    if payment is None:
        return None
    intent = _call(gateway.retrieve_payment_intent, intent_id)
    return _apply_intent(payment.pk, intent)


def _apply_intent(payment_id, intent):
    needs_refund = False
    with transaction.atomic():
        payment = Payment.objects.select_for_update().get(pk=payment_id)
        order = Order.objects.select_for_update().get(pk=payment.order_id)
        status = map_status(intent)

        charge = intent.get("latest_charge")
        if isinstance(charge, dict) or (charge is not None and not isinstance(charge, str)):
            payment.stripe_charge_id = charge.get("id") or ""
            payment.receipt_url = charge.get("receipt_url") or ""
            card = ((charge.get("payment_method_details") or {}).get("card")) or {}
            if card:
                payment.card_brand = card.get("brand") or ""
                payment.card_last4 = card.get("last4") or ""
                payment.card_exp_month = card.get("exp_month")
                payment.card_exp_year = card.get("exp_year")
            refunded = from_cents(charge.get("amount_refunded"))
            if status == P.SUCCEEDED and refunded > 0:
                status = P.REFUNDED if refunded >= payment.amount else P.PARTIALLY_REFUNDED
                payment.refunded_amount = refunded

        if status == P.FAILED:
            error = intent.get("last_payment_error") or {}
            payment.failure_code = (error.get("decline_code") or error.get("code") or "")[:64]
            payment.failure_message = (error.get("message") or "")[:255]
        elif status in Payment.PAID_STATUSES:
            payment.failure_code = payment.failure_message = ""

        newly_paid = status in Payment.PAID_STATUSES and payment.paid_at is None
        if newly_paid:
            payment.paid_at = timezone.now()
        payment.status = status
        payment.save()

        if newly_paid:
            if order.status == Order.Status.CANCELLED:
                needs_refund = True  # se pagó un pedido que ya estaba cancelado
            elif order.payment_status != Order.PaymentStatus.PAID:
                order.payment_status = Order.PaymentStatus.PAID
                order.paid_at = payment.paid_at
                order.save(update_fields=["payment_status", "paid_at", "updated_at"])
                transaction.on_commit(lambda: order_paid.send(sender=Order, order=order))
        if status == P.REFUNDED and order.payment_status == Order.PaymentStatus.PAID:
            order.payment_status = Order.PaymentStatus.REFUNDED
            order.save(update_fields=["payment_status", "updated_at"])

    if newly_paid:
        # Fuera de la transacción: hablan con Stripe.
        if needs_refund:
            try:
                refund_payment(payment, reason=Refund.Reason.ORDER_CANCELLED, note="Pagado después de cancelar el pedido")
            except PaymentError:
                log.exception("No se pudo reembolsar el pago %s de un pedido cancelado", payment.pk)
        metadata = intent.get("metadata") or {}
        method_id = intent.get("payment_method")
        if metadata.get("save_card") == "1" and isinstance(method_id, str):
            try:
                card = save_card_from_stripe(payment.user, method_id)
                Payment.objects.filter(pk=payment.pk, saved_card__isnull=True).update(saved_card=card)
            except PaymentError:
                log.exception("No se pudo guardar la tarjeta del pago %s", payment.pk)
    return Payment.objects.get(pk=payment_id)


# --------------------------------------------------------------------------- #
# Reembolsos
# --------------------------------------------------------------------------- #


def refund_payment(payment, *, amount=None, reason=Refund.Reason.REQUESTED, by=None, note=""):
    payment = Payment.objects.get(pk=payment.pk)
    refundable = payment.refundable_amount
    if refundable <= 0:
        raise PaymentError("Este pago no se puede reembolsar.")
    amount = refundable if amount is None else Decimal(amount).quantize(CENT)
    if amount <= 0 or amount > refundable:
        raise PaymentError(f"El monto debe ser mayor a 0 y no pasar de ${refundable:.2f}.")

    key = f"refund-{payment.pk}-{payment.refunds.count()}-{to_cents(amount)}"
    result = _call(
        gateway.create_refund, payment_intent_id=payment.stripe_payment_intent_id, amount_cents=to_cents(amount),
        reason=reason, metadata={"order_number": payment.order.number, "payment_id": str(payment.pk)},
        idempotency_key=key,
    )
    if result.get("status") == "failed":
        raise PaymentError("Stripe no pudo procesar el reembolso.")

    with transaction.atomic():
        payment = Payment.objects.select_for_update().get(pk=payment.pk)
        refund = Refund.objects.create(
            payment=payment, stripe_refund_id=result["id"], amount=amount, reason=reason,
            status=result.get("status") or "", note=note[:255], created_by=by,
        )
        payment.refunded_amount += amount
        full = payment.refunded_amount >= payment.amount
        payment.status = P.REFUNDED if full else P.PARTIALLY_REFUNDED
        payment.save()
        if full:
            order = Order.objects.select_for_update().get(pk=payment.order_id)
            if order.payment_status == Order.PaymentStatus.PAID:
                order.payment_status = Order.PaymentStatus.REFUNDED
                order.save(update_fields=["payment_status", "updated_at"])
        transaction.on_commit(lambda: payment_refunded.send(sender=Payment, payment=payment, refund=refund))
    return refund


def on_order_cancelled(sender, order, by=None, **kwargs):
    """Señal de pedidos: al cancelar, cierra el cobro abierto o reembolsa el ya pagado."""
    for payment in Payment.objects.filter(order=order):
        try:
            if payment.status in (P.REQUIRES_PAYMENT_METHOD, P.REQUIRES_ACTION, P.FAILED):
                try:
                    _call(gateway.cancel_payment_intent, payment.stripe_payment_intent_id)
                except PaymentError:
                    sync_payment(payment.stripe_payment_intent_id)  # si ya se pagó, se reembolsa solo
                    continue
                Payment.objects.filter(pk=payment.pk).update(status=P.CANCELED)
            elif payment.status in (P.SUCCEEDED, P.PARTIALLY_REFUNDED):
                refund_payment(payment, reason=Refund.Reason.ORDER_CANCELLED, by=by, note=f"Pedido {order.number} cancelado")
            # PROCESSING: cuando Stripe confirme, _apply_intent verá el pedido cancelado y reembolsará.
        except Exception:  # noqa: BLE001 - cancelar el pedido nunca debe fallar por esto
            log.exception("Al cerrar el pago %s del pedido cancelado %s", payment.pk, order.number)


# --------------------------------------------------------------------------- #
# Webhooks
# --------------------------------------------------------------------------- #

INTENT_EVENTS = {
    "payment_intent.succeeded", "payment_intent.payment_failed", "payment_intent.canceled",
    "payment_intent.processing", "payment_intent.requires_action",
}


def handle_event(event):
    """Procesa un evento ya verificado. Devuelve False si ya se había procesado."""
    obj = event["data"]["object"]
    record, created = StripeEvent.objects.get_or_create(
        event_id=event["id"], defaults={"type": event["type"], "object_id": obj.get("id") or ""}
    )
    if not created and record.processed_at:
        return False
    try:
        _dispatch(event["type"], obj)
    except Exception as e:  # noqa: BLE001 - se guarda y se re-lanza para que Stripe reintente
        StripeEvent.objects.filter(pk=record.pk).update(error=str(e)[:2000])
        raise
    StripeEvent.objects.filter(pk=record.pk).update(processed_at=timezone.now(), error="")
    return True


def _dispatch(event_type, obj):
    if event_type in INTENT_EVENTS:
        if sync_payment(obj["id"]) is None and (obj.get("metadata") or {}).get("order_number"):
            # Es un cobro nuestro pero aún no se guarda el Payment: que Stripe reintente en un rato.
            raise PaymentError(f"Pago {obj['id']} todavía no registrado")
    elif event_type in ("charge.refunded", "refund.updated", "charge.refund.updated"):
        intent_id = obj.get("payment_intent")
        if isinstance(intent_id, str):
            sync_payment(intent_id)
    elif event_type == "setup_intent.succeeded":
        customer = PaymentCustomer.objects.filter(stripe_customer_id=obj.get("customer") or "").select_related("user").first()
        if customer and isinstance(obj.get("payment_method"), str):
            save_card_from_stripe(customer.user, obj["payment_method"])
    elif event_type == "payment_method.detached":
        SavedCard.objects.filter(stripe_payment_method_id=obj["id"]).update(is_active=False, is_default=False)
    elif event_type in ("payment_method.updated", "payment_method.automatically_updated", "payment_method.card_automatically_updated"):
        card = obj.get("card") or {}
        if card:
            SavedCard.objects.filter(stripe_payment_method_id=obj["id"]).update(
                brand=card.get("brand") or "", last4=card.get("last4") or "",
                exp_month=card.get("exp_month") or 0, exp_year=card.get("exp_year") or 0,
            )
