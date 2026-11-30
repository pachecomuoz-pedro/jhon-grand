"""Única puerta hacia Stripe: todo lo demás (servicios, pruebas) habla con estas funciones.

El paquete `stripe` se importa al usarlo, así el proyecto arranca aunque no esté instalado
y las pruebas pueden sustituir este módulo por uno falso (sin red).
"""
from django.conf import settings


class StripeUnavailable(Exception):
    pass


def _stripe():
    if not settings.STRIPE_SECRET_KEY:
        raise StripeUnavailable("El pago con tarjeta no está configurado en esta tienda.")
    import stripe

    stripe.api_key = settings.STRIPE_SECRET_KEY
    return stripe


def _plain(obj):
    """Convierte lo que devuelve stripe-python (objetos que ya no son dict) en dicts y listas normales.

    Así el resto del código (y las pruebas con un Stripe falso) trabaja siempre con datos simples,
    sin importar la versión de la librería.
    """
    if isinstance(obj, dict):
        return {k: _plain(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_plain(v) for v in obj]
    if hasattr(obj, "to_dict"):
        return _plain(obj.to_dict())
    return obj


def create_customer(*, email, name, metadata):
    return _plain(_stripe().Customer.create(email=email, name=name, metadata=metadata))


def create_setup_intent(*, customer_id):
    return _plain(
        _stripe().SetupIntent.create(
            customer=customer_id, automatic_payment_methods={"enabled": True, "allow_redirects": "never"}, usage="on_session"
        )
    )


def retrieve_payment_method(payment_method_id):
    return _plain(_stripe().PaymentMethod.retrieve(payment_method_id))


def detach_payment_method(payment_method_id):
    return _plain(_stripe().PaymentMethod.detach(payment_method_id))


def create_payment_intent(**params):
    return _plain(_stripe().PaymentIntent.create(**params))


def retrieve_payment_intent(intent_id):
    # Con el último cargo ya expandido: trae marca, últimos 4, recibo y reembolsos.
    return _plain(_stripe().PaymentIntent.retrieve(intent_id, expand=["latest_charge"]))


def cancel_payment_intent(intent_id):
    return _plain(_stripe().PaymentIntent.cancel(intent_id))


def create_refund(*, payment_intent_id, amount_cents, reason, metadata, idempotency_key):
    params = {"payment_intent": payment_intent_id, "amount": amount_cents, "metadata": metadata}
    if reason in ("requested_by_customer", "duplicate", "fraudulent"):
        params["reason"] = reason
    return _plain(_stripe().Refund.create(idempotency_key=idempotency_key, **params))


def construct_event(payload, signature):
    """Verifica la firma del webhook (garantiza que lo envió Stripe) y devuelve el evento."""
    if not settings.STRIPE_WEBHOOK_SECRET:
        raise StripeUnavailable("Falta STRIPE_WEBHOOK_SECRET.")
    stripe = _stripe()
    return _plain(stripe.Webhook.construct_event(payload, signature, settings.STRIPE_WEBHOOK_SECRET))
