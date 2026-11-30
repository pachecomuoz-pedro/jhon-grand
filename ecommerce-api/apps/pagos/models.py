"""Pagos con tarjeta (Stripe).

IMPORTANTE (seguridad): aquí NUNCA se guarda el número de la tarjeta ni el CVC. Esos datos
los captura Stripe en el navegador y a nosotros solo nos llegan identificadores («tokens»)
y datos que se pueden mostrar sin riesgo: marca, últimos 4 dígitos y vencimiento.
"""
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models, transaction

from apps.core.models import TimeStampedModel


class PaymentCustomer(TimeStampedModel):
    """Vínculo entre un usuario de la tienda y su «Customer» en Stripe."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="payment_customer",
        verbose_name="usuario",
    )
    stripe_customer_id = models.CharField("cliente en Stripe", max_length=64, unique=True)

    class Meta:
        verbose_name = "cliente de pagos"
        verbose_name_plural = "clientes de pagos"

    def __str__(self):
        return f"{self.user} ({self.stripe_customer_id})"


class SavedCard(TimeStampedModel):
    """Tarjeta guardada por el cliente para pagar más rápido (solo datos no sensibles)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="saved_cards",
        verbose_name="cliente",
    )
    stripe_payment_method_id = models.CharField("método de pago en Stripe", max_length=64, unique=True)
    brand = models.CharField("marca", max_length=20, blank=True)  # visa, mastercard, amex...
    last4 = models.CharField("últimos 4 dígitos", max_length=4)
    exp_month = models.PositiveSmallIntegerField("mes de vencimiento")
    exp_year = models.PositiveSmallIntegerField("año de vencimiento")
    funding = models.CharField("tipo", max_length=10, blank=True)  # credit, debit, prepaid
    fingerprint = models.CharField("huella", max_length=64, blank=True)
    is_default = models.BooleanField("principal", default=False)
    # Borrado lógico: los pagos viejos siguen apuntando a la tarjeta que se usó.
    is_active = models.BooleanField("activa", default=True)

    class Meta:
        verbose_name = "tarjeta guardada"
        verbose_name_plural = "tarjetas guardadas"
        ordering = ["-is_default", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user"], condition=models.Q(is_default=True, is_active=True),
                name="unique_default_card_per_user",
            )
        ]

    def __str__(self):
        return f"{self.brand} •••• {self.last4}"

    @property
    def is_expired(self):
        from django.utils import timezone

        today = timezone.localdate()
        return (self.exp_year, self.exp_month) < (today.year, today.month)

    def save(self, *args, **kwargs):
        with transaction.atomic():
            others = SavedCard.objects.filter(user=self.user, is_default=True, is_active=True).exclude(pk=self.pk)
            if not self.is_active:
                self.is_default = False
            elif not self.is_default and not SavedCard.objects.filter(
                user=self.user, is_active=True
            ).exclude(pk=self.pk).exists():
                self.is_default = True  # la primera tarjeta queda como principal
            if self.is_default:
                others.update(is_default=False)
            super().save(*args, **kwargs)


class Payment(TimeStampedModel):
    """Un intento de cobro con tarjeta de un pedido (equivale a un PaymentIntent de Stripe).

    Es el historial de pagos: nunca se borra. Los datos de la tarjeta son una COPIA tomada
    al cobrar, para que el historial no cambie aunque el cliente borre la tarjeta.
    """

    class Status(models.TextChoices):
        REQUIRES_PAYMENT_METHOD = "requires_payment_method", "Esperando tarjeta"
        REQUIRES_ACTION = "requires_action", "Requiere verificación"
        PROCESSING = "processing", "Procesando"
        SUCCEEDED = "succeeded", "Pagado"
        FAILED = "failed", "Rechazado"
        CANCELED = "canceled", "Cancelado"
        PARTIALLY_REFUNDED = "partially_refunded", "Reembolsado parcialmente"
        REFUNDED = "refunded", "Reembolsado"

    OPEN_STATUSES = (Status.REQUIRES_PAYMENT_METHOD, Status.REQUIRES_ACTION, Status.PROCESSING, Status.FAILED)
    PAID_STATUSES = (Status.SUCCEEDED, Status.PARTIALLY_REFUNDED, Status.REFUNDED)

    order = models.ForeignKey(
        "pedidos.Order", on_delete=models.PROTECT, related_name="payments", verbose_name="pedido"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="payments", verbose_name="cliente"
    )
    stripe_payment_intent_id = models.CharField("PaymentIntent en Stripe", max_length=64, unique=True)
    stripe_charge_id = models.CharField("cargo en Stripe", max_length=64, blank=True)
    amount = models.DecimalField("monto", max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    currency = models.CharField("moneda", max_length=3, default="MXN")
    status = models.CharField("estado", max_length=24, choices=Status.choices, default=Status.REQUIRES_PAYMENT_METHOD)

    saved_card = models.ForeignKey(
        SavedCard, on_delete=models.SET_NULL, null=True, blank=True, related_name="payments",
        verbose_name="tarjeta guardada",
    )
    card_brand = models.CharField("marca", max_length=20, blank=True)
    card_last4 = models.CharField("últimos 4", max_length=4, blank=True)
    card_exp_month = models.PositiveSmallIntegerField("mes", null=True, blank=True)
    card_exp_year = models.PositiveSmallIntegerField("año", null=True, blank=True)

    failure_code = models.CharField("código de rechazo", max_length=64, blank=True)
    failure_message = models.CharField("motivo del rechazo", max_length=255, blank=True)
    receipt_url = models.URLField("recibo", max_length=500, blank=True)
    paid_at = models.DateTimeField("pagado el", null=True, blank=True)
    refunded_amount = models.DecimalField("reembolsado", max_digits=10, decimal_places=2, default=Decimal("0.00"))

    class Meta:
        verbose_name = "pago"
        verbose_name_plural = "pagos"
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["status", "-created_at"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="pago_monto_positivo"),
            models.CheckConstraint(condition=models.Q(refunded_amount__gte=0), name="pago_reembolso_no_negativo"),
        ]

    def __str__(self):
        return f"{self.order} · {self.amount} {self.currency} · {self.get_status_display()}"

    @property
    def refundable_amount(self):
        if self.status not in (self.Status.SUCCEEDED, self.Status.PARTIALLY_REFUNDED):
            return Decimal("0.00")
        return self.amount - self.refunded_amount


class Refund(TimeStampedModel):
    """Reembolso (total o parcial) de un pago. Queda registro de quién y por qué."""

    class Reason(models.TextChoices):
        REQUESTED = "requested_by_customer", "Solicitado por el cliente"
        DUPLICATE = "duplicate", "Cobro duplicado"
        FRAUDULENT = "fraudulent", "Fraudulento"
        ORDER_CANCELLED = "order_cancelled", "Pedido cancelado"

    payment = models.ForeignKey(Payment, on_delete=models.PROTECT, related_name="refunds", verbose_name="pago")
    stripe_refund_id = models.CharField("reembolso en Stripe", max_length=64, unique=True)
    amount = models.DecimalField("monto", max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    reason = models.CharField("motivo", max_length=24, choices=Reason.choices, default=Reason.REQUESTED)
    status = models.CharField("estado en Stripe", max_length=20, blank=True)
    note = models.CharField("nota", max_length=255, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+",
        verbose_name="hecho por",
    )

    class Meta:
        verbose_name = "reembolso"
        verbose_name_plural = "reembolsos"
        ordering = ["-created_at", "-id"]
        constraints = [models.CheckConstraint(condition=models.Q(amount__gt=0), name="reembolso_monto_positivo")]

    def __str__(self):
        return f"Reembolso {self.amount} de {self.payment}"


class StripeEvent(TimeStampedModel):
    """Eventos (webhooks) recibidos de Stripe. Sirve para no procesar dos veces el mismo y para auditar.

    Solo se guardan datos mínimos del evento, no su contenido completo.
    """

    event_id = models.CharField("evento", max_length=80, unique=True)
    type = models.CharField("tipo", max_length=80)
    object_id = models.CharField("objeto", max_length=80, blank=True)
    processed_at = models.DateTimeField("procesado el", null=True, blank=True)
    error = models.TextField("error", blank=True)

    class Meta:
        verbose_name = "evento de Stripe"
        verbose_name_plural = "eventos de Stripe"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.type} ({self.event_id})"
