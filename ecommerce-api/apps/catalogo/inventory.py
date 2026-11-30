"""Pantalla de inventario del panel: existencias por variante, lo más bajo primero."""
from django.db.models import Case, IntegerField, Q, Value, When
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import require_perm
from apps.core.utils import file_url
from apps.tienda.models import ConfiguracionTienda

from .models import ProductVariant

TOP = 10


def level(variant, threshold):
    if not variant.track_inventory:
        return "untracked"
    if variant.stock <= 0:
        return "out"
    if variant.stock <= threshold:
        return "low"
    return "ok"


def row(variant, threshold, request=None):
    product = variant.product
    image = next(iter(product.images.all()), None)
    return {
        "id": variant.id,
        "product_id": product.id,
        "product": product.name,
        "category": product.category.name,
        "variant": variant.label if variant.options else "",
        "sku": variant.sku,
        "stock": variant.stock,
        "track_inventory": variant.track_inventory,
        "is_active": variant.is_active and product.is_active,
        "level": level(variant, threshold),
        "image": file_url(request, image.image) if image and image.image else None,
    }


class InventoryView(APIView):
    """GET /api/catalogo/admin/inventory/

    ?search= (producto, SKU o código de barras)  ?category=<id>  ?level=low|out|ok  ?page=
    Devuelve:
      summary  conteos globales (no cambian con el filtro)
      top      las variantes más bajas (agotadas o con poco stock), máximo 10
      results  TODAS las demás variantes, paginadas, de menos a más existencias
    """

    permission_classes = [require_perm("catalogo.view_productvariant")]

    def get(self, request):
        threshold = ConfiguracionTienda.load().low_stock_threshold
        base = ProductVariant.objects.select_related("product__category").prefetch_related("product__images")
        tracked = base.filter(track_inventory=True, is_active=True, product__is_active=True)
        summary = {
            "threshold": threshold,
            "variants": base.count(),
            "out": tracked.filter(stock__lte=0).count(),
            "low": tracked.filter(stock__gt=0, stock__lte=threshold).count(),
        }

        p = request.query_params
        qs = base
        if search := p.get("search", "").strip():
            qs = qs.filter(
                Q(product__name__icontains=search) | Q(sku__icontains=search) | Q(barcode__icontains=search)
            )
        if category := p.get("category"):
            qs = qs.filter(product__category_id=category)
        if lv := p.get("level"):
            low_q = Q(track_inventory=True, stock__lte=threshold)
            if lv == "out":
                qs = qs.filter(track_inventory=True, stock__lte=0)
            elif lv == "low":
                qs = qs.filter(track_inventory=True, stock__gt=0, stock__lte=threshold)
            elif lv == "ok":
                qs = qs.exclude(low_q)

        # Las que no controlan existencias van al final; el resto de menor a mayor.
        qs = qs.annotate(
            _untracked=Case(When(track_inventory=False, then=Value(1)), default=Value(0), output_field=IntegerField())
        ).order_by("_untracked", "stock", "product__name", "id")

        top_ids = []
        top_rows = []
        if not p.get("level"):  # con un filtro de nivel, la lista ya es lo que se pidió
            top_qs = list(
                qs.filter(track_inventory=True, is_active=True, product__is_active=True, stock__lte=threshold)[:TOP]
            )
            top_ids = [v.id for v in top_qs]
            top_rows = [row(v, threshold, request) for v in top_qs]

        paginator = PageNumberPagination()
        paginator.page_size = 25
        page = paginator.paginate_queryset(qs.exclude(pk__in=top_ids), request)
        return Response(
            {
                "summary": summary,
                "top": top_rows,
                "count": paginator.page.paginator.count,
                "next": paginator.get_next_link(),
                "previous": paginator.get_previous_link(),
                "results": [row(v, threshold, request) for v in page],
            }
        )
