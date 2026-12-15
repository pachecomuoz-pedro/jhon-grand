from django import forms
from django.contrib import admin
from django.forms.models import BaseInlineFormSet

from .models import Category, Product, ProductImage, ProductVariant, StockMovement


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "parent", "order", "is_active")
    list_editable = ("order", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name", "slug")


class ProductAdminForm(forms.ModelForm):
    """Permite cambiar las opciones del producto y las de sus variantes en el mismo guardado."""

    class Meta:
        model = Product
        fields = "__all__"

    def _post_clean(self):
        self.instance._skip_variant_check = True
        super()._post_clean()


class VariantFormSet(BaseInlineFormSet):
    def _construct_form(self, i, **kwargs):
        form = super()._construct_form(i, **kwargs)
        # Cada variante se valida contra las opciones NUEVAS del producto (no las guardadas).
        form.instance.product = self.instance
        return form


class ProductVariantInline(admin.TabularInline):
    model = ProductVariant
    formset = VariantFormSet
    extra = 1
    fields = (
        "sku", "options", "price", "compare_at_price", "barcode", "vat_rate", "max_public_price",
        "units_per_case", "description", "track_inventory", "stock", "is_active",
    )
    readonly_fields = ("stock",)  # las existencias solo cambian con movimientos de inventario


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 0
    fields = ("image", "alt_text", "variant", "order")


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "brand", "is_active", "is_featured")
    list_filter = ("is_active", "is_featured", "category")
    list_editable = ("is_active", "is_featured")
    search_fields = ("name", "brand", "active_substance", "laboratory", "variants__barcode", "variants__sku")
    form = ProductAdminForm
    inlines = (ProductVariantInline, ProductImageInline)


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    """Solo se pueden crear movimientos; el historial no se edita ni se borra."""

    list_display = ("variant", "quantity", "reason", "stock_after", "created_by", "created_at")
    list_filter = ("reason",)
    search_fields = ("variant__sku", "variant__product__name")
    raw_id_fields = ("variant",)
    fields = ("variant", "quantity", "reason", "note")

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        obj.created_by = request.user
        super().save_model(request, obj, form, change)
