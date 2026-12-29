from django import forms
from django.contrib import admin
from django.shortcuts import redirect
from django.urls import reverse

from .models import Banner, ConfiguracionTienda, LegalPage

COLOR_FIELDS = ("primary_color", "secondary_color", "background_color", "text_color")


class ConfiguracionTiendaForm(forms.ModelForm):
    class Meta:
        model = ConfiguracionTienda
        fields = "__all__"
        # Selector de color nativo del navegador.
        widgets = {name: forms.TextInput(attrs={"type": "color"}) for name in COLOR_FIELDS}


@admin.register(ConfiguracionTienda)
class ConfiguracionTiendaAdmin(admin.ModelAdmin):
    """Una sola configuración: se abre directo el formulario de edición."""

    form = ConfiguracionTiendaForm
    readonly_fields = ("created_at", "updated_at")
    fieldsets = (
        ("Identidad", {"fields": ("name", "slogan", "description", "logo", "logo_dark", "favicon")}),
        ("Contacto", {"fields": ("contact_email", "contact_phone", "whatsapp", "address")}),
        ("Redes sociales", {"fields": ("facebook_url", "instagram_url", "tiktok_url")}),
        (
            "Tema visual",
            {
                "fields": (
                    "primary_color",
                    "secondary_color",
                    "background_color",
                    "text_color",
                    "theme_mode",
                    "font_family",
                    "heading_font",
                    "header_style",
                    "button_radius",
                    "brand_locked",
                )
            },
        ),
        (
            "Regional y envío",
            {"fields": ("currency", "shipping_flat_rate", "free_shipping_threshold", "min_order_amount", "low_stock_threshold")},
        ),
        (
            "Módulos",
            {
                "fields": (
                    "enable_reviews",
                    "enable_coupons",
                    "enable_guest_checkout",
                    "enable_delivery",
                    "enable_pickup",
                    "enable_abandoned_cart",
                    "abandoned_cart_hours",
                    "maintenance_mode",
                    "require_customer_approval",
                )
            },
        ),
        ("Fechas", {"fields": ("created_at", "updated_at")}),
    )

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def changelist_view(self, request, extra_context=None):
        obj = ConfiguracionTienda.load()
        return redirect(
            reverse("admin:tienda_configuraciontienda_change", args=[obj.pk])
        )


@admin.register(Banner)
class BannerAdmin(admin.ModelAdmin):
    list_display = ("__str__", "order", "is_active", "starts_at", "ends_at")
    list_editable = ("order", "is_active")
    list_filter = ("is_active",)
    search_fields = ("title", "subtitle")
    readonly_fields = ("created_at", "updated_at")


@admin.register(LegalPage)
class LegalPageAdmin(admin.ModelAdmin):
    list_display = ("title", "slug", "updated_at")
