"""Promociones: cupones, descuentos automáticos y regalos por compra.

Un solo modelo con tres tipos para que el panel los administre juntos:
- COUPON: descuento que el cliente activa escribiendo un código.
- AUTOMATIC: descuento para todos, sin código (se aplica solo cuando se cumple la condición).
- GIFT: «compra N y llévate un producto gratis» (producto de regalo elegido por la tienda).

Regla de negocio: nunca se acumulan; en cada compra se aplica solo la que más beneficia.
"""
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel


class Promotion(TimeStampedModel):
    class Kind(models.TextChoices):
        COUPON = "coupon", "Cupón (con código)"
        AUTOMATIC = "automatic", "Descuento automático"
        GIFT = "gift", "Producto de regalo"

    class DiscountType(models.TextChoices):
        PERCENT = "percent", "Porcentaje"
        FIXED = "fixed", "Monto fijo"

    name = models.CharField("nombre", max_length=120)
    kind = models.CharField("tipo", max_length=10, choices=Kind.choices)
    code = models.CharField(
        "código", max_length=30, blank=True, db_index=True,
        help_text="Solo para cupones. Se guarda en mayúsculas.",
    )
    discount_type = models.CharField(
        "tipo de descuento", max_length=8, choices=DiscountType.choices, blank=True
    )
    value = models.DecimalField(
        "valor", max_digits=10, decimal_places=2, default=0,
        help_text="Porcentaje (1-100) o monto en pesos, según el tipo.",
    )
    max_discount = models.DecimalField(
        "descuento máximo", max_digits=10, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(Decimal("0.01"))],
        help_text="Tope en pesos para descuentos por porcentaje (opcional).",
    )
    min_subtotal = models.DecimalField(
        "compra mínima", max_digits=10, decimal_places=2, default=0,
        help_text="Subtotal mínimo del carrito para que aplique.",
    )
    # Regalo
    buy_quantity = models.PositiveIntegerField(
        "piezas a comprar", null=True, blank=True, validators=[MinValueValidator(1)],
        help_text="Solo regalos: cuántas piezas debe llevar el cliente (sin contar el regalo).",
    )
    gift_variant = models.ForeignKey(
        "catalogo.ProductVariant", null=True, blank=True, on_delete=models.PROTECT,
        related_name="+", verbose_name="producto de regalo",
    )
    # Alcance: vacío = toda la tienda. Si se elige algo, solo cuentan esas categorías/productos/variantes.
    categories = models.ManyToManyField(
        "catalogo.Category", blank=True, related_name="+", verbose_name="categorías",
        help_text="Incluye sus subcategorías. Vacío = todas.",
    )
    products = models.ManyToManyField(
        "catalogo.Product", blank=True, related_name="+", verbose_name="productos",
        help_text="Productos concretos. Se suman a las categorías elegidas.",
    )
    variants = models.ManyToManyField(
        "catalogo.ProductVariant", blank=True, related_name="+", verbose_name="variantes",
        help_text="Variantes concretas (talla, color…). Se suman a lo demás.",
    )
    # Vigencia y límites
    starts_at = models.DateTimeField("empieza", null=True, blank=True)
    ends_at = models.DateTimeField("termina", null=True, blank=True)
    max_redemptions = models.PositiveIntegerField(
        "usos máximos", null=True, blank=True, validators=[MinValueValidator(1)],
        help_text="Entre todos los clientes. Vacío = sin límite.",
    )
    max_per_customer = models.PositiveIntegerField(
        "usos por cliente", null=True, blank=True, validators=[MinValueValidator(1)],
        help_text="Vacío = sin límite.",
    )
    is_active = models.BooleanField("activa", default=True)

    class Meta:
        verbose_name = "promoción"
        verbose_name_plural = "promociones"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.name

    def clean(self):
        errors = {}
        if self.kind == self.Kind.COUPON:
            if not (self.code or "").strip():
                errors["code"] = "El cupón necesita un código."
        else:
            self.code = ""
        if self.kind == self.Kind.GIFT:
            self.discount_type = ""
            self.value = Decimal("0")
            if not self.buy_quantity:
                errors["buy_quantity"] = "Indica cuántas piezas debe comprar el cliente."
            if self.gift_variant_id is None:
                errors["gift_variant"] = "Elige el producto de regalo."
        else:
            self.buy_quantity = None
            self.gift_variant = None
            if not self.discount_type:
                errors["discount_type"] = "Elige el tipo de descuento."
            elif self.value is None or self.value <= 0:
                errors["value"] = "El valor debe ser mayor que cero."
            elif self.discount_type == self.DiscountType.PERCENT and self.value > 100:
                errors["value"] = "El porcentaje no puede pasar de 100."
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            errors["ends_at"] = "La fecha final debe ser posterior a la inicial."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.code = (self.code or "").strip().upper()
        super().save(*args, **kwargs)
