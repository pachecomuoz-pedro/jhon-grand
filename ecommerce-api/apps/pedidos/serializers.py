from rest_framework import serializers

from apps.catalogo.models import ProductVariant
from apps.core.utils import file_url
from apps.users.models import Address

from .models import CartItem, Order, OrderItem, OrderStatusHistory
from .services import cart_evaluation, sellable_problem, stock_problem

# --------------------------------------------------------------------------- #
# Carrito
# --------------------------------------------------------------------------- #


def money(value):
    return f"{value:.2f}"


def gift_info(variant, request):
    """Datos para mostrar un producto de regalo (foto, nombre y descripción corta)."""
    product = variant.product
    images = list(product.images.all())
    main = next((i for i in images if i.variant_id in (None, variant.pk)), images[0] if images else None)
    text = " ".join((variant.description or "").split())
    return {
        "name": product.name,
        "variant": variant.label if variant.options else "",
        "slug": product.slug,
        "image": file_url(request, main.image) if main else None,
        "description": text if len(text) <= 140 else text[:137].rstrip() + "…",
    }


class CartItemSerializer(serializers.ModelSerializer):
    product = serializers.SerializerMethodField()
    variant = serializers.SerializerMethodField()
    unit_price = serializers.DecimalField(
        source="variant.price", max_digits=10, decimal_places=2, read_only=True
    )
    line_total = serializers.SerializerMethodField()
    issue = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = ("id", "product", "variant", "quantity", "unit_price", "line_total", "issue")

    def get_product(self, obj):
        product = obj.variant.product
        images = list(product.images.all())
        main = next((i for i in images if i.variant_id is None), images[0] if images else None)
        return {
            "id": product.id,
            "name": product.name,
            "slug": product.slug,
            "image": file_url(self.context.get("request"), main.image) if main else None,
        }

    def get_variant(self, obj):
        variant = obj.variant
        return {"id": variant.id, "sku": variant.sku, "options": variant.options}

    def get_line_total(self, obj):
        return money(obj.variant.price * obj.quantity)

    def get_issue(self, obj):
        """Aviso para mostrar en el carrito (agotado, ya no disponible...)."""
        return sellable_problem(obj.variant) or stock_problem(obj.variant, obj.quantity)


class CartSerializer(serializers.Serializer):
    """Carrito con precios vigentes. Se construye a partir de un Cart."""

    def to_representation(self, cart):
        items = list(
            cart.items.select_related("variant__product__category").prefetch_related(
                "variant__product__images"
            )
        )
        data = CartItemSerializer(items, many=True, context=self.context).data
        subtotal = sum(i.variant.price * i.quantity for i in items)
        evaluation = cart_evaluation(cart, cart.user)
        applied = evaluation.applied
        discount = None
        if applied:
            gift = applied.gift_variant
            discount = {
                "name": applied.promotion.name,
                "kind": applied.promotion.kind,
                "code": applied.promotion.code,
                "amount": money(applied.amount),
                "gift": None if gift is None else {
                    **gift_info(gift, self.context.get("request")),
                    "quantity": applied.gift_quantity,
                },
            }
        price_discount = None
        if evaluation.price_amount > 0:
            price_discount = {"name": evaluation.price_name, "amount": money(evaluation.price_amount)}
        return {
            "items": data,
            "item_count": sum(i.quantity for i in items),
            "subtotal": money(subtotal),
            "discount": discount,
            "price_discount": price_discount,
            "coupon_code": evaluation.coupon_code,
            "coupon_error": evaluation.coupon_error,
            "has_issues": any(row["issue"] for row in data),
        }


class AddItemSerializer(serializers.Serializer):
    variant = serializers.PrimaryKeyRelatedField(
        queryset=ProductVariant.objects.select_related("product__category")
    )
    quantity = serializers.IntegerField(min_value=1, max_value=999, default=1)


class CouponSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=30)


class QuantitySerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=1, max_value=999)


class MergeEntrySerializer(serializers.Serializer):
    variant = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1, max_value=999)


class MergeSerializer(serializers.Serializer):
    items = MergeEntrySerializer(many=True, max_length=100)


# --------------------------------------------------------------------------- #
# Checkout y pedidos
# --------------------------------------------------------------------------- #


class CheckoutSerializer(serializers.Serializer):
    fulfillment = serializers.ChoiceField(choices=Order.Fulfillment.choices)
    payment_method = serializers.ChoiceField(choices=Order.PaymentMethod.choices)
    address = serializers.IntegerField(required=False, allow_null=True, default=None)
    credit_days = serializers.IntegerField(required=False, allow_null=True, default=None)
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        address_id = attrs.pop("address", None)
        attrs["address"] = None
        if address_id is not None:
            address = Address.objects.select_related("customer").filter(
                pk=address_id, customer__user=self.context["request"].user, is_active=True
            ).first()
            if address is None:
                raise serializers.ValidationError({"address": "La dirección no existe."})
            attrs["address"] = address
        return attrs


class OrderItemSerializer(serializers.ModelSerializer):
    gift = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = ("product_name", "variant_label", "sku", "unit_price", "quantity", "line_total", "is_gift", "gift")

    def get_gift(self, obj):
        """Foto y descripción solo para los regalos (los demás productos no las necesitan aquí)."""
        if not obj.is_gift:
            return None
        return gift_info(obj.variant, self.context.get("request"))


class OrderHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = OrderStatusHistory
        fields = ("from_status", "to_status", "changed_by_name", "note", "created_at")

    def get_changed_by_name(self, obj):
        return obj.changed_by.get_full_name() if obj.changed_by else None


class OrderListSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = (
            "number", "status", "status_display", "fulfillment", "payment_method",
            "payment_status", "total", "item_count", "customer_name", "customer_email",
            "created_at", "credit_days", "credit_due_date",
        )

    def get_item_count(self, obj):
        return sum(item.quantity for item in obj.items.all())


class OrderDetailSerializer(OrderListSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    history = OrderHistorySerializer(many=True, read_only=True)
    can_cancel = serializers.SerializerMethodField()

    class Meta(OrderListSerializer.Meta):
        fields = OrderListSerializer.Meta.fields + (
            "subtotal", "discount_amount", "discount_name", "discount_code", "price_discount_amount", "price_discount_name", "shipping_cost", "customer_phone", "shipping_address", "notes",
            "paid_at", "credit_settled_via", "can_cancel", "items", "history",
        )

    def get_can_cancel(self, obj):
        return obj.status == Order.Status.PENDING and obj.payment_status != Order.PaymentStatus.PAID


class MarkPaidSerializer(serializers.Serializer):
    """Para pedidos a crédito: con qué liquidó el cliente (se muestra en Pagos)."""

    settled_via = serializers.ChoiceField(choices=["transfer", "cash", "other"], required=False, default="")


class StatusChangeSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Order.Status.choices)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
