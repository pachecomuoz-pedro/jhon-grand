from rest_framework import serializers

from .models import Payment, Refund, SavedCard


class SavedCardSerializer(serializers.ModelSerializer):
    is_expired = serializers.BooleanField(read_only=True)

    class Meta:
        model = SavedCard
        fields = ("id", "brand", "last4", "exp_month", "exp_year", "funding", "is_default", "is_expired")


class AddCardSerializer(serializers.Serializer):
    payment_method_id = serializers.CharField(max_length=64)
    make_default = serializers.BooleanField(required=False, default=False)


class PayOrderSerializer(serializers.Serializer):
    saved_card = serializers.IntegerField(required=False, allow_null=True, default=None)
    save_card = serializers.BooleanField(required=False, default=False)


class ConfirmSerializer(serializers.Serializer):
    payment_intent_id = serializers.CharField(max_length=64)


class RefundInputSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, allow_null=True, default=None)
    reason = serializers.ChoiceField(choices=Refund.Reason.choices, required=False, default=Refund.Reason.REQUESTED)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class PaymentSerializer(serializers.ModelSerializer):
    """Lo que ve el cliente de sus propios pagos."""

    order_number = serializers.CharField(source="order.number", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Payment
        fields = (
            "id", "order_number", "amount", "currency", "status", "status_display", "card_brand",
            "card_last4", "refunded_amount", "failure_message", "receipt_url", "paid_at", "created_at",
        )


class RefundSerializer(serializers.ModelSerializer):
    reason_display = serializers.CharField(source="get_reason_display", read_only=True)
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Refund
        fields = ("id", "amount", "reason", "reason_display", "status", "note", "created_by_name", "created_at")

    def get_created_by_name(self, obj):
        return obj.created_by.get_full_name() if obj.created_by else None


class StaffPaymentSerializer(PaymentSerializer):
    customer_name = serializers.CharField(source="user.get_full_name", read_only=True)
    customer_email = serializers.CharField(source="user.email", read_only=True)
    refundable_amount = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    refunds = RefundSerializer(many=True, read_only=True)

    class Meta(PaymentSerializer.Meta):
        fields = PaymentSerializer.Meta.fields + (
            "stripe_payment_intent_id", "stripe_charge_id", "failure_code", "card_exp_month",
            "card_exp_year", "customer_name", "customer_email", "refundable_amount", "refunds",
        )
