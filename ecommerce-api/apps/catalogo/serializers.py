from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from apps.core.utils import file_url

from .models import (
    Category,
    InsufficientStock,
    Product,
    ProductImage,
    ProductVariant,
    StockMovement,
    validate_option_names,
    validate_options,
)
from .services import create_variant

PRICE = {"max_digits": 10, "decimal_places": 2, "read_only": True}


def run_clean(probe):
    """Ejecuta el clean() del modelo y lo convierte en error 400 de la API."""
    try:
        probe.clean()
    except DjangoValidationError as e:
        raise serializers.ValidationError(serializers.as_serializer_error(e))


def current(attrs, instance, name, default=None):
    """Valor nuevo si viene en la petición; si no, el actual de la instancia."""
    if name in attrs:
        return attrs[name]
    return getattr(instance, name) if instance is not None else default


def user_of(serializer):
    request = serializer.context.get("request")
    user = getattr(request, "user", None)
    return user if user is not None and user.is_authenticated else None


# --------------------------------------------------------------------------- #
# Público (solo lectura, lo que ve el cliente)
# --------------------------------------------------------------------------- #


class CategoryPublicSerializer(serializers.ModelSerializer):
    parent = serializers.SlugRelatedField(slug_field="slug", read_only=True)
    image = serializers.SerializerMethodField()
    image_active = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ("id", "name", "slug", "parent", "description", "image", "image_active", "order", "updated_at")

    def get_image(self, obj):
        return file_url(self.context.get("request"), obj.image)

    def get_image_active(self, obj):
        return file_url(self.context.get("request"), obj.image_active)


class CategoryRefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ("id", "name", "slug")


def live_promos(context):
    """Promociones públicas vigentes, calculadas una sola vez por petición."""
    from apps.promociones import services as promos

    if "_live_promos" not in context:
        context["_live_promos"] = promos.live_public_promotions()
    return context["_live_promos"]


class VariantPublicSerializer(serializers.ModelSerializer):
    in_stock = serializers.BooleanField(read_only=True)
    promo_price = serializers.SerializerMethodField()

    class Meta:
        model = ProductVariant
        fields = (
            "id", "sku", "options", "price", "compare_at_price", "promo_price", "in_stock",
            "barcode", "description", "vat_rate", "max_public_price", "units_per_case",
        )

    def get_promo_price(self, obj):
        """Precio con el descuento automático vigente (None si no hay)."""
        from apps.promociones import services as promos

        percent = promos.best_percent(obj.product, live_promos(self.context), obj)
        price = promos.promo_price(obj.price, percent)
        return str(price) if price is not None else None


class ImagePublicSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ("id", "image", "alt_text", "variant")

    def get_image(self, obj):
        return file_url(self.context.get("request"), obj.image)


class ProductListSerializer(serializers.ModelSerializer):
    category = CategoryRefSerializer(read_only=True)
    image = serializers.SerializerMethodField()
    min_price = serializers.DecimalField(**PRICE)
    max_price = serializers.DecimalField(**PRICE)
    in_stock = serializers.SerializerMethodField()
    promotions = serializers.SerializerMethodField()
    promo_min_price = serializers.SerializerMethodField()
    promo_max_price = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = (
            "id", "name", "slug", "brand", "category", "image",
            "min_price", "max_price", "promo_min_price", "promo_max_price",
            "in_stock", "is_featured", "cold_chain", "promotions", "updated_at",
        )

    def _promo_bounds(self, obj):
        """(mín, máx) de precios ya con descuento por variante, o None si ninguna variante tiene descuento."""
        from apps.promociones import services as promos

        live = live_promos(self.context)
        prices, any_discount = [], False
        for v in obj.variants.all():
            if not v.is_active:
                continue
            promo = promos.promo_price(v.price, promos.best_percent(obj, live, v))
            any_discount = any_discount or promo is not None
            prices.append(promo if promo is not None else v.price)
        return (min(prices), max(prices)) if any_discount else None

    def get_promo_min_price(self, obj):
        b = self._promo_bounds(obj)
        return str(b[0]) if b else None

    def get_promo_max_price(self, obj):
        b = self._promo_bounds(obj)
        return str(b[1]) if b else None

    def get_promotions(self, obj):
        """Etiquetas de promoción vigentes que aplican a este producto (se calculan una vez por petición)."""
        from apps.promociones import services as promos

        return promos.badges_for_product(obj, live_promos(self.context))

    def get_image(self, obj):
        images = list(obj.images.all())
        main = next((i for i in images if i.variant_id is None), images[0] if images else None)
        return file_url(self.context.get("request"), main.image) if main else None

    def get_in_stock(self, obj):
        return any(v.in_stock for v in obj.variants.all())


class ProductDetailSerializer(ProductListSerializer):
    variants = VariantPublicSerializer(many=True, read_only=True)
    images = ImagePublicSerializer(many=True, read_only=True)
    description = serializers.SerializerMethodField()

    def get_description(self, obj):
        """Descripción de la primera variante que la tenga (para SEO); cada variante trae la suya."""
        return next((v.description for v in obj.variants.all() if v.description), "")

    class Meta(ProductListSerializer.Meta):
        fields = ProductListSerializer.Meta.fields + (
            "active_substance", "laboratory", "cold_chain",
            "description", "specs", "option_names", "variants", "images",
        )


# --------------------------------------------------------------------------- #
# Personal (CRUD completo, protegido por permisos de rol)
# --------------------------------------------------------------------------- #


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = (
            "id", "name", "slug", "parent", "description", "image", "image_active",
            "order", "is_active", "created_at", "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")

    def validate(self, attrs):
        parent = attrs.get("parent")
        if parent is not None:
            probe = self.instance or Category()
            if probe.would_create_cycle(parent):
                raise serializers.ValidationError(
                    {"parent": "Una categoría no puede quedar dentro de sí misma."}
                )
        return attrs


class VariantSerializer(serializers.ModelSerializer):
    initial_stock = serializers.IntegerField(
        write_only=True, required=False, min_value=0, default=0,
        help_text="Solo al crear: genera el movimiento de inventario inicial.",
    )

    class Meta:
        model = ProductVariant
        fields = (
            "id", "product", "sku", "barcode", "description", "vat_rate", "max_public_price", "units_per_case",
            "options", "price", "compare_at_price", "track_inventory", "stock", "is_active", "initial_stock",
        )
        read_only_fields = ("stock",)
        extra_kwargs = {"sku": {"validators": []}}  # la unicidad se revisa en validate_sku

    def validate_sku(self, value):
        value = (value or "").strip().upper()
        if not value:
            return None
        clash = ProductVariant.objects.filter(sku=value)
        if self.instance is not None:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("Ya existe una variante con ese SKU.")
        return value

    def validate(self, attrs):
        instance = self.instance
        product = attrs.get("product") or (instance.product if instance else None)
        if instance is not None and product != instance.product:
            raise serializers.ValidationError({"product": "No se puede mover una variante a otro producto."})
        if product is None:  # variante anidada: la valida el producto
            return attrs
        probe = ProductVariant(
            pk=instance.pk if instance else None,
            product=product,
            options=current(attrs, instance, "options", {}),
            price=current(attrs, instance, "price"),
            compare_at_price=current(attrs, instance, "compare_at_price"),
        )
        run_clean(probe)
        return attrs

    def create(self, validated_data):
        product = validated_data.pop("product")
        return create_variant(product, validated_data, user_of(self))

    def update(self, instance, validated_data):
        validated_data.pop("initial_stock", None)
        validated_data.pop("product", None)
        return super().update(instance, validated_data)


class ProductVariantNestedSerializer(VariantSerializer):
    """Variante dentro de un producto (sin el campo `product`)."""

    class Meta(VariantSerializer.Meta):
        fields = tuple(f for f in VariantSerializer.Meta.fields if f != "product")


class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ("id", "product", "variant", "image", "alt_text", "order")

    def validate(self, attrs):
        instance = self.instance
        probe = ProductImage(
            product=current(attrs, instance, "product"),
            variant=current(attrs, instance, "variant"),
        )
        run_clean(probe)
        return attrs


class ProductSerializer(serializers.ModelSerializer):
    variants = ProductVariantNestedSerializer(many=True, required=False)
    images = ProductImageSerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = (
            "id", "name", "slug", "category", "brand", "active_substance", "laboratory", "cold_chain",
            "specs", "option_names", "is_active", "is_featured", "variants", "images",
            "created_at", "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")

    def validate(self, attrs):
        instance = self.instance
        probe = Product(
            pk=instance.pk if instance else None,
            option_names=current(attrs, instance, "option_names", []),
            specs=current(attrs, instance, "specs", {}),
        )
        run_clean(probe)

        variants = attrs.get("variants")
        if instance is None and not variants:
            raise serializers.ValidationError(
                {"variants": "Agrega al menos una variante (con su precio)."}
            )
        seen, skus = [], set()
        for number, data in enumerate(variants or [], start=1):
            sku = data.get("sku")
            if sku:
                if sku in skus:
                    raise serializers.ValidationError(
                        {"variants": [f"Variante {number}: el SKU {sku} está repetido."]}
                    )
                skus.add(sku)
            options = data.get("options", {})
            try:
                validate_options(probe.option_names, options)
            except DjangoValidationError as e:
                raise serializers.ValidationError({"variants": [f"Variante {number}: {e.messages[0]}"]})
            if options in seen:
                raise serializers.ValidationError(
                    {"variants": [f"Variante {number}: repite las opciones de otra variante."]}
                )
            seen.append(options)
            run_clean(ProductVariant(
                options=options, price=data.get("price"),
                compare_at_price=data.get("compare_at_price"),
            ))
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        variants = validated_data.pop("variants", [])
        product = Product.objects.create(**validated_data)
        user = user_of(self)
        for data in variants:
            create_variant(product, data, user)
        return product

    def update(self, instance, validated_data):
        if "variants" in validated_data:
            raise serializers.ValidationError(
                {"variants": "Edita las variantes en /api/catalogo/admin/variants/."}
            )
        return super().update(instance, validated_data)


class StockMovementSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockMovement
        fields = ("id", "variant", "quantity", "reason", "note", "stock_after", "created_by", "created_at")
        read_only_fields = ("stock_after", "created_by", "created_at")

    def validate_quantity(self, value):
        if value == 0:
            raise serializers.ValidationError("La cantidad no puede ser cero.")
        return value

    def validate(self, attrs):
        run_clean(StockMovement(variant=attrs["variant"], quantity=attrs["quantity"]))
        return attrs

    def create(self, validated_data):
        try:
            return StockMovement.objects.create(created_by=user_of(self), **validated_data)
        except InsufficientStock as e:  # carrera entre dos movimientos simultáneos
            raise serializers.ValidationError({"quantity": str(e)})


class SetOptionsVariantSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    options = serializers.DictField(child=serializers.CharField(allow_blank=True))


class SetOptionsSerializer(serializers.Serializer):
    """Cambia los ejes de variación del producto y las opciones de TODAS sus variantes de una sola vez.

    Hace falta porque el producto no acepta ejes nuevos mientras sus variantes tengan los viejos,
    y cada variante tampoco acepta opciones nuevas mientras el producto tenga los ejes viejos.
    """

    option_names = serializers.ListField(child=serializers.CharField(allow_blank=True), allow_empty=True)
    variants = SetOptionsVariantSerializer(many=True, allow_empty=True)

    def validate(self, attrs):
        product = self.context["product"]
        names = [n.strip() for n in attrs["option_names"]]
        try:
            validate_option_names(names)
        except DjangoValidationError as e:
            raise serializers.ValidationError({"option_names": e.messages})

        given = [v["id"] for v in attrs["variants"]]
        existing = set(product.variants.values_list("id", flat=True))
        if len(given) != len(set(given)) or set(given) != existing:
            raise serializers.ValidationError(
                {"variants": "Envía todas las variantes del producto, una sola vez cada una."}
            )
        seen = []
        for number, variant in enumerate(attrs["variants"], start=1):
            options = {k: v.strip() for k, v in variant["options"].items()}
            try:
                validate_options(names, options)
            except DjangoValidationError as e:
                raise serializers.ValidationError({"variants": [f"Variante {number}: {e.messages[0]}"]})
            if options in seen:
                raise serializers.ValidationError(
                    {"variants": [f"Variante {number}: repite las opciones de otra variante."]}
                )
            seen.append(options)
            variant["options"] = options
        attrs["option_names"] = names
        return attrs
