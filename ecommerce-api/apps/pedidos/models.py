"""Carrito y pedidos.

- El carrito vive en el servidor, uno por cliente autenticado. No guarda precios: siempre
  muestra los precios vigentes.
- Al hacer checkout se crea el pedido con una COPIA de precios, nombres y dirección, y se
  descuentan las existencias con movimientos de inventario (motivo "venta").
- Los cambios de estado pasan siempre por services.change_status (reglas + historial).
"""
from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models, transaction

from apps.core.models import TimeStampedModel


class Cart(TimeStampedModel):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="cart",
        verbose_name="cliente",
    )
    coupon_code = models.CharField("cupón", max_length=30, blank=True)
    abandoned_notified_at = models.DateTimeField("recordatorio enviado", null=True, blank=True)

    class Meta:
        verbose_name = "carrito"
        verbose_name_plural = "carritos"

    def __str__(self):
        return f"Carrito de {self.user}"


class CartItem(TimeStampedModel):
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name="items")
    variant = models.ForeignKey(
        "catalogo.ProductVariant", on_delete=models.CASCADE, related_name="+",
        verbose_name="variante",
    )
    quantity = models.PositiveIntegerField("cantidad", validators=[MinValueValidator(1)])

    class Meta:
        verbose_name = "artículo del carrito"
        verbose_name_plural = "artículos del carrito"
        ordering = ["created_at", "id"]
        constraints = [
            models.UniqueConstraint(fields=["cart", "variant"], name="carrito_variante_unica"),
            models.CheckConstraint(condition=models.Q(quantity__gte=1), name="carrito_cantidad_minima"),
        ]


class Order(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pendiente"
        CONFIRMED = "confirmed", "Confirmado"
        PREPARING = "preparing", "En preparación"
        READY = "ready", "Listo"
        SHIPPED = "shipped", "En camino"
        DELIVERED = "delivered", "Entregado"
        CANCELLED = "cancelled", "Cancelado"

    class Fulfillment(models.TextChoices):
        DELIVERY = "delivery", "Envío a domicilio"
        PICKUP = "pickup", "Recoger en tienda"

    class PaymentMethod(models.TextChoices):
        CASH = "cash", "Efectivo (al recibir o recoger)"
        TRANSFER = "transfer", "Transferencia"
        CARD = "card", "Tarjeta"
        CREDIT = "credit", "Crédito"

    class PaymentStatus(models.TextChoices):
        PENDING = "pending", "Pendiente"
        PAID = "paid", "Pagado"
        REFUNDED = "refunded", "Reembolsado"

    number = models.CharField("número", max_length=20, unique=True, null=True, editable=False)
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="orders",
        verbose_name="cliente",
    )
    status = models.CharField("estado", max_length=12, choices=Status.choices, default=Status.PENDING)
    fulfillment = models.CharField("entrega", max_length=10, choices=Fulfillment.choices)
    payment_method = models.CharField("método de pago", max_length=10, choices=PaymentMethod.choices)
    payment_status = models.CharField(
        "estado del pago", max_length=10, choices=PaymentStatus.choices, default=PaymentStatus.PENDING
    )
    paid_at = models.DateTimeField("pagado el", null=True, blank=True)
    # Solo pedidos a crédito: plazo elegido, fecha límite y cómo terminó pagando el cliente.
    credit_days = models.PositiveSmallIntegerField("días de crédito", null=True, blank=True)
    credit_due_date = models.DateField("vence el", null=True, blank=True, db_index=True)
    credit_settled_via = models.CharField("liquidado con", max_length=10, blank=True, choices=[("transfer", "Transferencia"), ("cash", "Efectivo"), ("other", "Otro")])

    # Copia de los datos del cliente y de la dirección al momento de comprar.
    customer_name = models.CharField("nombre", max_length=300)
    customer_email = models.EmailField("correo")
    customer_phone = models.CharField("teléfono", max_length=20, blank=True)
    shipping_address = models.JSONField("dirección de entrega", default=dict, blank=True)
    notes = models.TextField("notas del cliente", blank=True)

    subtotal = models.DecimalField("subtotal", max_digits=10, decimal_places=2)
    discount_amount = models.DecimalField("descuento", max_digits=10, decimal_places=2, default=0)
    # Copia de la promoción aplicada (el pedido no cambia si la promoción se edita después).
    promotion = models.ForeignKey(
        "promociones.Promotion", null=True, blank=True, on_delete=models.SET_NULL,
        related_name="orders", verbose_name="promoción aplicada",
    )
    discount_name = models.CharField("nombre de la promoción", max_length=120, blank=True)
    discount_code = models.CharField("cupón usado", max_length=30, blank=True)
    # Parte de `discount_amount` que viene de descuentos de precio (automáticos en %).
    price_discount_amount = models.DecimalField("descuento de precio", max_digits=10, decimal_places=2, default=0)
    price_discount_name = models.CharField("nombre del descuento de precio", max_length=240, blank=True)
    shipping_cost = models.DecimalField("envío", max_digits=10, decimal_places=2, default=0)
    total = models.DecimalField("total", max_digits=10, decimal_places=2)

    class Meta:
        verbose_name = "pedido"
        verbose_name_plural = "pedidos"
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["status", "-created_at"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(total__gte=0), name="pedido_total_no_negativo"),
        ]

    def __str__(self):
        return self.number or f"Pedido {self.pk}"

    def save(self, *args, **kwargs):
        with transaction.atomic():
            super().save(*args, **kwargs)
            if not self.number:
                self.number = f"P{self.pk:06d}"
                super().save(update_fields=["number", "updated_at"])


class OrderItem(TimeStampedModel):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    variant = models.ForeignKey(
        "catalogo.ProductVariant", on_delete=models.PROTECT, related_name="+",
        verbose_name="variante",
    )
    # Copias: el pedido no cambia aunque el producto se edite después.
    product_name = models.CharField("producto", max_length=200)
    variant_label = models.CharField("variante", max_length=200, blank=True)
    sku = models.CharField("SKU", max_length=64, blank=True)
    unit_price = models.DecimalField("precio unitario", max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField("cantidad")
    line_total = models.DecimalField("importe", max_digits=10, decimal_places=2)
    is_gift = models.BooleanField("regalo", default=False)
    tracked_stock = models.BooleanField(
        "descontó existencias", default=True,
        help_text="Si es verdadero, al cancelar se reingresan las existencias.",
    )

    class Meta:
        verbose_name = "artículo del pedido"
        verbose_name_plural = "artículos del pedido"
        ordering = ["id"]

    def __str__(self):
        return f"{self.quantity} x {self.product_name}"


class OrderStatusHistory(TimeStampedModel):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="history")
    from_status = models.CharField("de", max_length=12, blank=True)
    to_status = models.CharField("a", max_length=12)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="+", verbose_name="cambiado por",
    )
    note = models.CharField("nota", max_length=255, blank=True)

    class Meta:
        verbose_name = "historial de estado"
        verbose_name_plural = "historial de estados"
        ordering = ["created_at", "id"]
