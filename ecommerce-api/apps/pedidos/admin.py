from django.contrib import admin

from .models import Order, OrderItem, OrderStatusHistory


class ReadOnlyInline(admin.TabularInline):
    extra = 0
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False


class OrderItemInline(ReadOnlyInline):
    model = OrderItem
    fields = ("product_name", "variant_label", "sku", "unit_price", "quantity", "line_total")


class HistoryInline(ReadOnlyInline):
    model = OrderStatusHistory
    fields = ("created_at", "from_status", "to_status", "changed_by", "note")
    readonly_fields = fields


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    """Solo consulta. Los cambios de estado y de pago se hacen por la API, que aplica las
    reglas (transiciones válidas, inventario, historial)."""

    list_display = ("number", "customer_name", "status", "payment_status", "fulfillment", "total", "created_at")
    list_filter = ("status", "payment_status", "fulfillment")
    search_fields = ("number", "customer_name", "customer_email")
    inlines = (OrderItemInline, HistoryInline)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
