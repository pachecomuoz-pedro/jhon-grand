from django.conf import settings
from rest_framework import serializers

from .models import LegalPage, Banner, ConfiguracionTienda


def _file_url(request, field_file):
    """URL absoluta de un archivo, o None si no hay archivo."""
    if not field_file:
        return None
    url = field_file.url
    return request.build_absolute_uri(url) if request else url


class BannerPublicSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    mobile_image = serializers.SerializerMethodField()

    class Meta:
        model = Banner
        fields = (
            "id",
            "title",
            "subtitle",
            "image",
            "mobile_image",
            "link_url",
            "button_text",
        )

    def get_image(self, obj):
        return _file_url(self.context.get("request"), obj.image)

    def get_mobile_image(self, obj):
        return _file_url(self.context.get("request"), obj.mobile_image)


class ConfiguracionTiendaPublicSerializer(serializers.ModelSerializer):
    """Lo que el front necesita para pintar la tienda. Solo datos públicos.

    El bloque `theme` tiene la forma que espera el generador de tema de MUI.
    """

    logo = serializers.SerializerMethodField()
    favicon = serializers.SerializerMethodField()
    logo_dark = serializers.SerializerMethodField()
    contact = serializers.SerializerMethodField()
    social = serializers.SerializerMethodField()
    theme = serializers.SerializerMethodField()
    modules = serializers.SerializerMethodField()
    seo = serializers.SerializerMethodField()
    checkout = serializers.SerializerMethodField()
    banners = serializers.SerializerMethodField()

    class Meta:
        model = ConfiguracionTienda
        fields = (
            "name",
            "slogan",
            "description",
            "logo",
            "logo_dark",
            "favicon",
            "currency",
            "contact",
            "social",
            "theme",
            "modules",
            "seo",
            "checkout",
            "banners",
        )

    def _request(self):
        return self.context.get("request")

    def get_logo(self, obj):
        return _file_url(self._request(), obj.logo)

    def get_logo_dark(self, obj):
        return _file_url(self._request(), obj.logo_dark)

    def get_favicon(self, obj):
        return _file_url(self._request(), obj.favicon)

    def get_contact(self, obj):
        return {
            "email": obj.contact_email,
            "phone": obj.contact_phone,
            "whatsapp": obj.whatsapp,
            "address": obj.address,
            "hours": obj.business_hours,
            "serviceArea": obj.service_area,
        }

    def get_seo(self, obj):
        return {
            "homeTitle": obj.seo_home_title,
            "homeDescription": obj.seo_home_description,
            "catalogTitle": obj.seo_catalog_title,
            "catalogDescription": obj.seo_catalog_description,
            "categorySuffix": obj.seo_category_suffix,
            "image": _file_url(self._request(), obj.seo_image),
            "analyticsId": obj.analytics_id,
            "searchConsole": obj.search_console_token,
        }

    def get_social(self, obj):
        return {
            "facebook": obj.facebook_url,
            "instagram": obj.instagram_url,
            "tiktok": obj.tiktok_url,
        }

    def get_theme(self, obj):
        return {
            "mode": obj.theme_mode,
            "primary": obj.primary_color,
            "secondary": obj.secondary_color,
            "background": obj.background_color,
            "text": obj.text_color,
            "fontFamily": obj.font_family,
            "headingFont": obj.heading_font or obj.font_family,
            "headerStyle": obj.header_style,
            "buttonRadius": obj.button_radius,
        }

    def get_modules(self, obj):
        return {
            "reviews": obj.enable_reviews,
            "coupons": obj.enable_coupons,
            "guestCheckout": obj.enable_guest_checkout,
            "delivery": obj.enable_delivery,
            "pickup": obj.enable_pickup,
            "maintenance": obj.maintenance_mode,
            "customerApproval": obj.require_customer_approval,
        }

    def get_checkout(self, obj):
        threshold = obj.free_shipping_threshold
        return {
            "shippingFlatRate": f"{obj.shipping_flat_rate:.2f}",
            "freeShippingFrom": None if threshold is None else f"{threshold:.2f}",
            "minOrderAmount": f"{obj.min_order_amount:.2f}",
            # Pago con tarjeta (Stripe): activo solo si el servidor tiene sus claves. La clave
            # publicable es pública por diseño; la secreta nunca sale del servidor.
            "card": {
                "enabled": bool(settings.STRIPE_SECRET_KEY and settings.STRIPE_PUBLISHABLE_KEY),
                "publishableKey": settings.STRIPE_PUBLISHABLE_KEY,
            },
        }

    def get_banners(self, obj):
        banners = Banner.objects.visibles()
        return BannerPublicSerializer(
            banners, many=True, context=self.context
        ).data


# --------------------------------------------------------------------------- #
# Panel administrativo
# --------------------------------------------------------------------------- #


# Lo que fija la marca cuando está bloqueada.
THEME_FIELDS = (
    "primary_color", "secondary_color", "background_color", "text_color", "theme_mode",
    "font_family", "heading_font", "header_style", "button_radius",
)


class ConfiguracionTiendaStaffSerializer(serializers.ModelSerializer):
    """Configuración completa para el panel. Los archivos viajan como multipart.

    Para quitar el logo o el favicon se envía `remove_logo` / `remove_favicon`.
    """

    remove_logo = serializers.BooleanField(write_only=True, required=False, default=False)
    remove_favicon = serializers.BooleanField(write_only=True, required=False, default=False)
    remove_logo_dark = serializers.BooleanField(write_only=True, required=False, default=False)
    remove_seo_image = serializers.BooleanField(write_only=True, required=False, default=False)
    brand_locked = serializers.BooleanField(read_only=True)

    class Meta:
        model = ConfiguracionTienda
        fields = (
            "name", "slogan", "description", "logo", "logo_dark", "favicon", "remove_logo", "remove_logo_dark", "remove_favicon",
            "contact_email", "contact_phone", "whatsapp", "address", "business_hours", "service_area",
            "seo_home_title", "seo_home_description", "seo_catalog_title", "seo_catalog_description", "seo_category_suffix",
            "seo_image", "remove_seo_image", "analytics_id", "search_console_token",
            "facebook_url", "instagram_url", "tiktok_url",
            "primary_color", "secondary_color", "background_color", "text_color",
            "theme_mode", "font_family", "heading_font", "header_style", "button_radius", "brand_locked", "currency",
            "shipping_flat_rate", "free_shipping_threshold", "min_order_amount", "low_stock_threshold",
            "enable_reviews", "enable_coupons", "enable_guest_checkout", "enable_abandoned_cart", "abandoned_cart_hours",
            "enable_delivery", "enable_pickup", "maintenance_mode", "require_customer_approval",
        )

    def validate(self, attrs):
        def value(name):
            return attrs.get(name, getattr(self.instance, name))

        if not value("enable_delivery") and not value("enable_pickup"):
            raise serializers.ValidationError(
                "Activa al menos una forma de entrega: envío a domicilio o recoger en tienda."
            )
        return attrs

    def update(self, instance, validated_data):
        if instance.brand_locked:  # la marca la define quien instala la tienda, no el dueño
            for name in THEME_FIELDS:
                validated_data.pop(name, None)
        for flag, field in (("remove_logo", "logo"), ("remove_logo_dark", "logo_dark"), ("remove_favicon", "favicon"), ("remove_seo_image", "seo_image")):
            if validated_data.pop(flag, False) and field not in validated_data:
                getattr(instance, field).delete(save=False)
                setattr(instance, field, "")
        if validated_data.get("seo_image"):
            from apps.core.images import cover_jpeg

            try:
                validated_data["seo_image"] = cover_jpeg(validated_data["seo_image"])
            except Exception:
                raise serializers.ValidationError({"seo_image": "La imagen está dañada o no es válida."})
            validated_data["seo_image"].name = "compartir.jpg"
        return super().update(instance, validated_data)


class BannerStaffSerializer(serializers.ModelSerializer):
    clear_mobile_image = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = Banner
        fields = (
            "id", "title", "subtitle", "image", "mobile_image", "clear_mobile_image",
            "link_url", "button_text", "order", "is_active", "starts_at", "ends_at",
        )

    def validate(self, attrs):
        start = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        end = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        if start and end and end <= start:
            raise serializers.ValidationError(
                {"ends_at": "Debe ser posterior a la fecha de inicio."}
            )
        return attrs

    def update(self, instance, validated_data):
        if validated_data.pop("clear_mobile_image", False) and "mobile_image" not in validated_data:
            instance.mobile_image.delete(save=False)
            instance.mobile_image = ""
        return super().update(instance, validated_data)

    def create(self, validated_data):
        validated_data.pop("clear_mobile_image", None)
        return super().create(validated_data)


class LegalPagePublicSerializer(serializers.ModelSerializer):
    is_template = serializers.BooleanField(read_only=True)

    class Meta:
        model = LegalPage
        fields = ("slug", "title", "body", "is_template", "updated_at")


class LegalPageStaffSerializer(LegalPagePublicSerializer):
    class Meta(LegalPagePublicSerializer.Meta):
        read_only_fields = ("slug", "updated_at")
