from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel


class Campaign(TimeStampedModel):
    """Aviso personalizado que el personal manda desde el panel a una audiencia de clientes.

    Al enviarse se crea una Notification por cada destinatario; esta fila es el registro (historial)
    de quién mandó qué, a quién y cuántos lo recibieron.
    """

    class Audience(models.TextChoices):
        ALL = "all", "Todos los clientes"
        BUYERS = "buyers", "Clientes que ya han comprado"
        USERS = "users", "Clientes elegidos"

    title = models.CharField("título", max_length=120)
    body = models.CharField("mensaje", max_length=500)
    link = models.CharField("enlace", max_length=300, blank=True)
    audience = models.CharField("audiencia", max_length=10, choices=Audience.choices)
    promotional = models.BooleanField(
        "es promoción",
        default=True,
        help_text="Si es promoción, solo la reciben quienes aceptaron promociones (salvo clientes elegidos a mano).",
    )
    recipients_count = models.PositiveIntegerField("destinatarios", default=0)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="+", verbose_name="enviada por",
    )

    class Meta:
        verbose_name = "campaña de notificación"
        verbose_name_plural = "campañas de notificación"
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class Notification(TimeStampedModel):
    """Aviso para UN usuario: aparece en la campana de la tienda."""

    class Kind(models.TextChoices):
        ORDER = "order", "Pedido"
        PAYMENT = "payment", "Pago"
        PROMO = "promo", "Promoción"
        SYSTEM = "system", "Aviso"
        STOCK = "stock", "Inventario"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications",
        verbose_name="usuario",
    )
    kind = models.CharField("tipo", max_length=10, choices=Kind.choices, default=Kind.SYSTEM)
    title = models.CharField("título", max_length=120)
    body = models.CharField("mensaje", max_length=500, blank=True)
    link = models.CharField("enlace", max_length=300, blank=True)
    read_at = models.DateTimeField("leída el", null=True, blank=True)
    campaign = models.ForeignKey(
        Campaign, null=True, blank=True, on_delete=models.SET_NULL, related_name="notifications",
        verbose_name="campaña",
    )

    class Meta:
        verbose_name = "notificación"
        verbose_name_plural = "notificaciones"
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
            models.Index(fields=["user", "read_at"]),
        ]

    def __str__(self):
        return f"{self.user_id}: {self.title}"

    @property
    def is_read(self):
        return self.read_at is not None
