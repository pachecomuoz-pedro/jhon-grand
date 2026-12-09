"""Catálogo: categorías, productos, variantes, imágenes e inventario.

Modelo de datos:
- Todo producto tiene al menos una variante; la variante lleva precio, SKU y existencias.
  Un producto simple (abarrotes) tiene una sola variante con options = {}.
- `Product.option_names` define qué ejes de variación tiene (["Talla", "Color"]) y cada
  variante guarda sus valores en `options` ({"Talla": "M", "Color": "Rojo"}).
- `Product.specs` son datos informativos libres ({"Material": "Algodón"}).
- Las existencias cambian SOLO mediante StockMovement (historial auditable).
"""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction
from django.utils.text import slugify

from apps.core.models import TimeStampedModel
from apps.tienda.validators import MaxFileSize

from .signals import stock_changed

# --------------------------------------------------------------------------- #
# Utilidades de validación
# --------------------------------------------------------------------------- #


def unique_slug(model, source, pk=None):
    base = slugify(source)[:120] or "item"
    qs = model.objects.exclude(pk=pk) if pk else model.objects.all()
    slug, n = base, 2
    while qs.filter(slug=slug).exists():
        slug = f"{base}-{n}"
        n += 1
    return slug


def validate_option_names(names):
    if not isinstance(names, list) or any(
        not isinstance(n, str) or not n.strip() for n in names
    ):
        raise ValidationError('Debe ser una lista de nombres, por ejemplo ["Talla", "Color"].')
    if len({n.strip().lower() for n in names}) != len(names):
        raise ValidationError("Los nombres de las opciones no se pueden repetir.")


def validate_specs(specs):
    if not isinstance(specs, dict) or any(
        not str(k).strip() or not isinstance(v, (str, int, float, bool))
        for k, v in specs.items()
    ):
        raise ValidationError(
            'Las especificaciones deben ser pares simples, por ejemplo {"Material": "Algodón"}.'
        )


def validate_options(option_names, options):
    if not isinstance(options, dict):
        raise ValidationError('Las opciones deben ser un objeto, por ejemplo {"Talla": "M"}.')
    if set(options) != set(option_names):
        esperadas = ", ".join(option_names) or "ninguna"
        raise ValidationError(f"Las opciones de la variante deben ser exactamente: {esperadas}.")
    if any(not isinstance(v, str) or not v.strip() for v in options.values()):
        raise ValidationError("Cada opción debe tener un valor de texto.")


# --------------------------------------------------------------------------- #
# Categorías
# --------------------------------------------------------------------------- #


class Category(TimeStampedModel):
    name = models.CharField("nombre", max_length=120)
    slug = models.SlugField(
        "slug", max_length=140, unique=True, blank=True,
        help_text="Déjalo vacío para generarlo a partir del nombre.",
    )
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT,
        related_name="children", verbose_name="categoría padre",
    )
    description = models.TextField("descripción", blank=True)
    image = models.ImageField(
        "imagen", upload_to="catalogo/categorias/", blank=True, validators=[MaxFileSize(3)]
    )
    image_active = models.ImageField(
        "imagen (seleccionada)", upload_to="catalogo/categorias/", blank=True, validators=[MaxFileSize(3)],
        help_text="Opcional. Se muestra cuando la categoría está seleccionada (por ejemplo, la versión en dorado sobre fondo oscuro).",
    )
    order = models.PositiveSmallIntegerField("orden", default=0)
    is_active = models.BooleanField("activa", default=True)

    class Meta:
        verbose_name = "categoría"
        verbose_name_plural = "categorías"
        ordering = ["order", "name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(Category, self.name, self.pk)
        super().save(*args, **kwargs)

    def would_create_cycle(self, parent):
        """¿Poner a `parent` como padre de esta categoría formaría un ciclo?"""
        node = parent
        while node is not None:
            if self.pk and node.pk == self.pk:
                return True
            node = node.parent
        return False

    def clean(self):
        if self.parent_id and self.would_create_cycle(self.parent):
            raise ValidationError({"parent": "Una categoría no puede quedar dentro de sí misma."})

    def descendant_ids(self):
        """Id de esta categoría y de todas sus subcategorías."""
        ids, frontier = [self.pk], [self.pk]
        while frontier:
            frontier = list(
                Category.objects.filter(parent_id__in=frontier).values_list("pk", flat=True)
            )
            ids += frontier
        return ids


# --------------------------------------------------------------------------- #
# Productos y variantes
# --------------------------------------------------------------------------- #


class Product(TimeStampedModel):
    name = models.CharField("nombre", max_length=200)
    slug = models.SlugField(
        "slug", max_length=140, unique=True, blank=True,
        help_text="Déjalo vacío para generarlo a partir del nombre.",
    )
    category = models.ForeignKey(
        Category, on_delete=models.PROTECT, related_name="products", verbose_name="categoría"
    )
    brand = models.CharField("marca", max_length=100, blank=True)
    active_substance = models.CharField(
        "sustancia activa", max_length=200, blank=True, db_index=True,
        help_text="Opcional. Los productos con la misma sustancia activa se muestran como relacionados y se encuentran al buscarla.",
    )
    laboratory = models.CharField("laboratorio", max_length=150, blank=True)
    barcode = models.CharField("código de barras", max_length=50, blank=True, db_index=True)
    vat_rate = models.DecimalField(
        "tasa de IVA (%)", max_digits=5, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="Informativa (por ejemplo 0 o 16). Vacía = no se muestra.",
    )
    max_public_price = models.DecimalField(
        "precio máximo al público", max_digits=10, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0)],
        help_text="Precio máximo de venta al público (PMP). Es informativo; el precio de venta sigue en las variantes.",
    )
    units_per_case = models.PositiveIntegerField(
        "cantidad por corrugado", null=True, blank=True, validators=[MinValueValidator(1)],
        help_text="Piezas que trae cada caja corrugada.",
    )
    cold_chain = models.BooleanField(
        "red fría", default=False,
        help_text="Requiere refrigeración (cadena de frío, normalmente 2–8 °C). Muestra una leyenda destacada.",
    )
    description = models.TextField("descripción", blank=True)
    specs = models.JSONField(
        "especificaciones", default=dict, blank=True,
        help_text='Datos informativos. Ej: {"Material": "Algodón", "Garantía": "1 año"}',
    )
    option_names = models.JSONField(
        "opciones de variación", default=list, blank=True,
        help_text='Ejes de variación. Ej: ["Talla", "Color"]. Vacío si no tiene variaciones.',
    )
    is_active = models.BooleanField("activo", default=True)
    is_featured = models.BooleanField("destacado", default=False)

    class Meta:
        verbose_name = "producto"
        verbose_name_plural = "productos"
        ordering = ["name"]
        indexes = [models.Index(fields=["is_active", "category"])]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        self.active_substance = " ".join(self.active_substance.split())
        self.laboratory = " ".join(self.laboratory.split())
        self.barcode = "".join(self.barcode.split())
        if not self.slug:
            self.slug = unique_slug(Product, self.name, self.pk)
        super().save(*args, **kwargs)

    def clean(self):
        errors = {}
        try:
            validate_option_names(self.option_names)
        except ValidationError as e:
            errors["option_names"] = e.messages
        try:
            validate_specs(self.specs)
        except ValidationError as e:
            errors["specs"] = e.messages
        # El admin de Django edita producto y variantes en un solo guardado y valida las variantes
        # por su cuenta, por eso allí se omite esta revisión contra la base de datos.
        if "option_names" not in errors and self.pk and not getattr(self, "_skip_variant_check", False):
            for variant in self.variants.all():
                try:
                    validate_options(self.option_names, variant.options)
                except ValidationError:
                    errors["option_names"] = [
                        "Hay variantes que no coinciden con estas opciones. "
                        "Edita o elimina esas variantes primero."
                    ]
                    break
        if errors:
            raise ValidationError(errors)


class ProductVariant(TimeStampedModel):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="variants", verbose_name="producto"
    )
    sku = models.CharField(
        "SKU", max_length=64, unique=True, null=True, blank=True,
        help_text="Código interno. Déjalo vacío para generarlo.",
    )
    barcode = models.CharField("código de barras", max_length=64, blank=True)
    options = models.JSONField(
        "opciones", default=dict, blank=True,
        help_text='Ej: {"Talla": "M", "Color": "Rojo"}. Vacío en productos sin variaciones.',
    )
    price = models.DecimalField(
        "precio", max_digits=10, decimal_places=2, validators=[MinValueValidator(0)]
    )
    compare_at_price = models.DecimalField(
        "precio anterior (tachado)", max_digits=10, decimal_places=2,
        null=True, blank=True, validators=[MinValueValidator(0)],
    )
    track_inventory = models.BooleanField("controlar existencias", default=True)
    # Solo cambia mediante StockMovement.
    stock = models.IntegerField("existencias", default=0, editable=False)
    is_active = models.BooleanField("activa", default=True)

    class Meta:
        verbose_name = "variante"
        verbose_name_plural = "variantes"
        ordering = ["product_id", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(stock__gte=0), name="variante_stock_no_negativo"),
            models.CheckConstraint(condition=models.Q(price__gte=0), name="variante_precio_no_negativo"),
        ]

    def __str__(self):
        return f"{self.product.name} ({self.label})"

    @property
    def label(self):
        return " / ".join(self.options.values()) if self.options else "Única"

    @property
    def in_stock(self):
        return (not self.track_inventory) or self.stock > 0

    def save(self, *args, **kwargs):
        self.sku = (self.sku or "").strip().upper() or None
        with transaction.atomic():
            super().save(*args, **kwargs)
            if self.sku is None:
                self.sku = f"V{self.pk:06d}"
                super().save(update_fields=["sku", "updated_at"])

    def clean(self):
        errors = {}
        if (
            self.price is not None
            and self.compare_at_price is not None
            and self.compare_at_price <= self.price
        ):
            errors["compare_at_price"] = ["Debe ser mayor que el precio actual."]
        if self.product_id:
            try:
                validate_options(self.product.option_names, self.options)
            except ValidationError as e:
                errors["options"] = e.messages
            else:
                siblings = self.product.variants.all()
                if self.pk:
                    siblings = siblings.exclude(pk=self.pk)
                if any(other.options == self.options for other in siblings):
                    errors["options"] = ["Ya existe una variante con esas mismas opciones."]
        if errors:
            raise ValidationError(errors)


class ProductImage(TimeStampedModel):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="images", verbose_name="producto"
    )
    variant = models.ForeignKey(
        ProductVariant, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="images", verbose_name="variante",
        help_text="Opcional: imagen propia de una variante (ej. un color).",
    )
    image = models.ImageField(
        "imagen", upload_to="catalogo/productos/", validators=[MaxFileSize(5)]
    )
    alt_text = models.CharField("texto alternativo", max_length=200, blank=True)
    order = models.PositiveSmallIntegerField("orden", default=0)

    class Meta:
        verbose_name = "imagen de producto"
        verbose_name_plural = "imágenes de producto"
        ordering = ["order", "id"]

    def __str__(self):
        return f"Imagen de {self.product}"

    def clean(self):
        if self.variant_id and self.product_id and self.variant.product_id != self.product_id:
            raise ValidationError({"variant": "La variante no pertenece a este producto."})


# --------------------------------------------------------------------------- #
# Inventario
# --------------------------------------------------------------------------- #


class InsufficientStock(ValueError):
    """El movimiento dejaría las existencias por debajo de cero."""


class StockMovement(TimeStampedModel):
    """Entrada (+) o salida (-) de inventario. Inmutable: se corrige con otro movimiento."""

    class Reason(models.TextChoices):
        INITIAL = "initial", "Inventario inicial"
        PURCHASE = "purchase", "Compra a proveedor"
        SALE = "sale", "Venta"
        RETURN = "return", "Devolución"
        ADJUSTMENT = "adjustment", "Ajuste"
        DAMAGE = "damage", "Merma"

    variant = models.ForeignKey(
        ProductVariant, on_delete=models.PROTECT, related_name="movements",
        verbose_name="variante",
    )
    quantity = models.IntegerField("cantidad", help_text="Positiva = entra, negativa = sale.")
    reason = models.CharField("motivo", max_length=20, choices=Reason.choices)
    note = models.CharField("nota", max_length=255, blank=True)
    stock_after = models.IntegerField("existencias resultantes", editable=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="+", verbose_name="registrado por",
    )

    class Meta:
        verbose_name = "movimiento de inventario"
        verbose_name_plural = "movimientos de inventario"
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(condition=~models.Q(quantity=0), name="movimiento_cantidad_no_cero"),
        ]

    def __str__(self):
        return f"{self.variant} {self.quantity:+d}"

    def clean(self):
        if self._state.adding and self.variant_id and self.quantity:
            if self.variant.stock + self.quantity < 0:
                raise ValidationError(
                    {"quantity": f"Solo hay {self.variant.stock} en existencia."}
                )

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("Los movimientos de inventario no se pueden modificar.")
        with transaction.atomic():
            variant = ProductVariant.objects.select_for_update().get(pk=self.variant_id)
            new_stock = variant.stock + self.quantity
            if new_stock < 0:
                raise InsufficientStock(
                    f"Existencias insuficientes: hay {variant.stock} y se piden {-self.quantity}."
                )
            ProductVariant.objects.filter(pk=variant.pk).update(stock=new_stock)
            self.stock_after = new_stock
            super().save(*args, **kwargs)
            old_stock, variant_id = variant.stock, variant.pk
            transaction.on_commit(
                lambda: stock_changed.send(
                    sender=ProductVariant, variant_id=variant_id, old_stock=old_stock, new_stock=new_stock
                )
            )

    def delete(self, *args, **kwargs):
        raise ValueError("Los movimientos de inventario no se pueden eliminar.")
