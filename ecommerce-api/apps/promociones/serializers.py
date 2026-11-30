from rest_framework import serializers

from apps.catalogo.models import Category, Product, ProductVariant

from .models import Promotion


class PromotionSerializer(serializers.ModelSerializer):
    used_count = serializers.IntegerField(read_only=True, default=0)
    gift_name = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()
    categories = serializers.PrimaryKeyRelatedField(many=True, queryset=Category.objects.all(), required=False)
    products = serializers.PrimaryKeyRelatedField(many=True, queryset=Product.objects.all(), required=False)
    variants = serializers.PrimaryKeyRelatedField(many=True, queryset=ProductVariant.objects.all(), required=False)
    variant_names = serializers.SerializerMethodField()
    scope_label = serializers.SerializerMethodField()
    category_names = serializers.SerializerMethodField()
    product_names = serializers.SerializerMethodField()

    class Meta:
        model = Promotion
        fields = (
            "id", "name", "kind", "code", "discount_type", "value", "max_discount", "min_subtotal",
            "buy_quantity", "gift_variant", "gift_name", "categories", "products", "variants", "scope_label",
            "category_names", "product_names", "variant_names", "starts_at", "ends_at", "max_redemptions",
            "max_per_customer", "is_active", "used_count", "status", "created_at",
        )
        read_only_fields = ("created_at",)
        extra_kwargs = {"code": {"required": False, "allow_blank": True}}

    def get_category_names(self, obj):
        return [{"id": c.id, "name": c.name} for c in obj.categories.all()]

    def get_product_names(self, obj):
        return [{"id": p.id, "name": p.name} for p in obj.products.all()]

    def get_variant_names(self, obj):
        return [{"id": v.id, "name": self._variant_name(v)} for v in obj.variants.all()]

    @staticmethod
    def _variant_name(v):
        return f"{v.product.name} — {v.label}" if v.options else v.product.name

    def get_scope_label(self, obj):
        names = [c.name for c in obj.categories.all()] + [p.name for p in obj.products.all()] + [self._variant_name(v) for v in obj.variants.all()]
        if not names:
            return "Toda la tienda"
        return ", ".join(names[:3]) + (f" y {len(names) - 3} más" if len(names) > 3 else "")

    def get_gift_name(self, obj):
        v = obj.gift_variant
        if v is None:
            return None
        return f"{v.product.name} — {v.label}" if v.options else v.product.name

    def get_status(self, obj):
        from django.utils import timezone

        now = timezone.now()
        if not obj.is_active:
            return "inactive"
        if obj.starts_at and now < obj.starts_at:
            return "scheduled"
        if obj.ends_at and now >= obj.ends_at:
            return "expired"
        if obj.max_redemptions is not None and getattr(obj, "used_count", 0) >= obj.max_redemptions:
            return "exhausted"
        return "active"

    def validate_gift_variant(self, value):
        if value is not None and not value.is_active:
            raise serializers.ValidationError("Ese producto está desactivado.")
        return value

    def validate(self, attrs):
        # Reutiliza Promotion.clean() con los valores finales (incluye lo ya guardado al editar).
        skip = {"id", "created_at", "used_count", "categories", "products", "variants"}
        data = {f: getattr(self.instance, f, None) for f in self.Meta.fields if hasattr(Promotion, f) and f not in skip}
        data.update({k: v for k, v in attrs.items() if k not in skip})
        probe = Promotion(**data)
        try:
            probe.clean()
        except Exception as e:  # ValidationError de Django
            if hasattr(e, "message_dict"):
                raise serializers.ValidationError(
                    {k: v[0] if isinstance(v, list) else v for k, v in e.message_dict.items()}
                )
            raise
        # clean() limpia los campos que no aplican al tipo
        for field in ("code", "discount_type", "value", "buy_quantity", "gift_variant"):
            attrs[field] = getattr(probe, field)
        code = (attrs.get("code") or "").strip().upper()
        if code:
            dup = Promotion.objects.filter(code=code).exclude(pk=getattr(self.instance, "pk", None))
            if dup.exists():
                raise serializers.ValidationError({"code": "Ya existe un cupón con ese código."})
        return attrs


class GiftChoiceSerializer(serializers.ModelSerializer):
    label = serializers.SerializerMethodField()

    class Meta:
        model = ProductVariant
        fields = ("id", "label", "stock", "track_inventory")

    def get_label(self, obj):
        return f"{obj.product.name} — {obj.label}" if obj.options else obj.product.name
