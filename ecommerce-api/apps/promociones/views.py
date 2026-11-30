from django.db.models import Count, Q
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.catalogo.models import ProductVariant
from apps.core.permissions import ModelPermissions, require_perm
from apps.pedidos.models import Order

from .models import Promotion
from .serializers import GiftChoiceSerializer, PromotionSerializer


class PromotionStaffViewSet(viewsets.ModelViewSet):
    """?kind=coupon|automatic|gift  ?is_active=true|false  ?search="""

    serializer_class = PromotionSerializer
    permission_classes = [ModelPermissions]
    queryset = Promotion.objects.all()

    def get_queryset(self):
        qs = (
            Promotion.objects.select_related("gift_variant__product").prefetch_related("categories", "products", "variants__product")
            .annotate(
                used_count=Count("orders", filter=~Q(orders__status=Order.Status.CANCELLED))
            )
        )
        p = self.request.query_params
        if kind := p.get("kind"):
            qs = qs.filter(kind=kind)
        if p.get("is_active") in ("true", "false"):
            qs = qs.filter(is_active=p["is_active"] == "true")
        if search := p.get("search"):
            qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs

    def perform_destroy(self, instance):
        if instance.orders.exists():
            from rest_framework.exceptions import ValidationError

            raise ValidationError("Ya se usó en pedidos. Desactívala en su lugar.")
        instance.delete()

    @action(detail=False, methods=["get"], url_path="gift-options",
            permission_classes=[require_perm("promociones.view_promotion")])
    def gift_options(self, request):
        """Variantes que se pueden regalar (activas). ?search="""
        qs = ProductVariant.objects.filter(is_active=True, product__is_active=True).select_related("product")
        if search := request.query_params.get("search"):
            qs = qs.filter(Q(product__name__icontains=search) | Q(sku__icontains=search))
        return Response(GiftChoiceSerializer(qs.order_by("product__name", "id")[:30], many=True).data)
