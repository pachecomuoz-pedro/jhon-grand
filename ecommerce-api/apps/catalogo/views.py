from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Case, IntegerField, Max, Min, ProtectedError, Prefetch, Q, Value, When
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ParseError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.core.permissions import ModelPermissions, require_perm
from apps.core.utils import file_url

from . import search as fuzzy
from .models import Category, Product, ProductImage, ProductVariant, StockMovement
from .serializers import (
    live_promos,
    CategoryPublicSerializer,
    CategorySerializer,
    ProductDetailSerializer,
    ProductImageSerializer,
    ProductListSerializer,
    ProductSerializer,
    SetOptionsSerializer,
    StockMovementSerializer,
    VariantSerializer,
)

# --------------------------------------------------------------------------- #
# Público
# --------------------------------------------------------------------------- #


class CategoryPublicViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /api/catalogo/categories/?parent=root|<slug>"""

    serializer_class = CategoryPublicSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    pagination_class = None
    lookup_field = "slug"

    def get_queryset(self):
        qs = Category.objects.filter(is_active=True).select_related("parent")
        parent = self.request.query_params.get("parent")
        if parent == "root":
            qs = qs.filter(parent__isnull=True)
        elif parent:
            qs = qs.filter(parent__slug=parent)
        return qs


def _decimal_param(request, name):
    raw = request.query_params.get(name)
    if raw in (None, ""):
        return None
    try:
        return Decimal(raw)
    except InvalidOperation:
        raise ParseError(f"'{name}' debe ser un número.")


class ProductPublicViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /api/catalogo/products/ con ?category= ?search= ?min_price= ?max_price=
    ?featured=1 ?ordering=price|-price|name|-name|newest"""

    permission_classes = [AllowAny]
    authentication_classes = []
    lookup_field = "slug"
    ORDERINGS = {
        "price": "min_price", "-price": "-min_price",
        "name": "name", "-name": "-name", "newest": "-created_at",
    }

    def get_serializer_class(self):
        return ProductDetailSerializer if self.action == "retrieve" else ProductListSerializer

    def get_queryset(self):
        active = Q(variants__is_active=True)
        qs = (
            Product.objects.filter(is_active=True, category__is_active=True)
            .annotate(
                min_price=Min("variants__price", filter=active),
                max_price=Max("variants__price", filter=active),
            )
            .filter(min_price__isnull=False)  # solo productos con alguna variante activa
            .select_related("category")
            .prefetch_related(
                Prefetch("variants", queryset=ProductVariant.objects.filter(is_active=True)),
                "images",
            )
        )
        params = self.request.query_params
        if slug := params.get("category"):
            category = Category.objects.filter(slug=slug, is_active=True).first()
            qs = qs.filter(category_id__in=category.descendant_ids()) if category else qs.none()
        fuzzy_order = None
        if text := params.get("search"):
            exact = qs.filter(
                Q(name__icontains=text) | Q(brand__icontains=text) | Q(active_substance__icontains=text)
                | Q(laboratory__icontains=text) | Q(id__in=ProductVariant.objects.filter(barcode=text.replace(" ", "")).values("product_id"))
            )
            if exact.exists():
                qs = exact
            else:
                # Sin coincidencia literal: lo más parecido (errores de tecleo, acentos).
                ranked = [e["id"] for e in fuzzy.rank(text)]
                qs = qs.filter(id__in=ranked)
                fuzzy_order = Case(*[When(id=pk, then=Value(i)) for i, pk in enumerate(ranked)], default=Value(len(ranked)), output_field=IntegerField())
        if not getattr(self, "_variant_mode", False):  # por variante, el precio se filtra tarjeta por tarjeta
            if (low := _decimal_param(self.request, "min_price")) is not None:
                qs = qs.filter(min_price__gte=low)
            if (high := _decimal_param(self.request, "max_price")) is not None:
                qs = qs.filter(min_price__lte=high)
        if related := params.get("related_to"):
            # Mismos principios activos que el producto indicado (sin incluirlo a él).
            base = Product.objects.filter(slug=related).values_list("active_substance", flat=True).first()
            qs = qs.filter(active_substance__iexact=base).exclude(slug=related) if base else qs.none()
        if params.get("featured") in ("1", "true"):
            qs = qs.filter(is_featured=True)
        if fuzzy_order is not None and not params.get("ordering"):
            return qs.annotate(_rank=fuzzy_order).order_by("_rank", "id")
        return qs.order_by(self.ORDERINGS.get(params.get("ordering"), "name"), "id")

    @action(detail=False, url_path="variant-cards")
    def variant_cards(self, request):
        """GET /products/variant-cards/?search=actron → una tarjeta por variante (listados, búsqueda y filas del inicio).

        Acepta los mismos filtros que el listado. Si lo escrito también nombra la variante («actron 400»), de cada
        producto solo salen las que coinciden. Un producto sin opciones sale una sola vez. Cada fila trae
        `variant_id` y `variant_label` para abrir el producto con esa variante ya elegida.
        """
        from apps.promociones import services as promos

        self._variant_mode = True
        products = list(self.filter_queryset(self.get_queryset()))
        low, high = _decimal_param(request, "min_price"), _decimal_param(request, "max_price")
        context = self.get_serializer_context()
        listed = {d["id"]: d for d in ProductListSerializer(products, many=True, context=context).data}
        live = live_promos(context)
        q_tokens = fuzzy.tokens(request.query_params.get("search", ""))
        request_obj = context.get("request")
        rows = []
        for product in products:
            d = listed[product.id]
            variants = [v for v in product.variants.all() if v.is_active]
            with_options = [v for v in variants if v.options]
            if not with_options:
                rows.append({**d, "variant_id": None, "variant_label": ""})
                continue
            scored = [(fuzzy.variant_matches(q_tokens, v.label), v) for v in with_options]
            best = max(score for score, _ in scored)
            chosen = [v for score, v in scored if score > 0] if best > 0 else [v for _, v in scored]
            images = list(product.images.all())
            for v in chosen:
                own = next((i for i in images if i.variant_id == v.pk), None)
                promo = promos.promo_price(v.price, promos.best_percent(product, live, v))
                rows.append({
                    **d,
                    "image": file_url(request_obj, own.image) if own else d["image"],
                    "min_price": str(v.price), "max_price": str(v.price),
                    "promo_min_price": str(promo) if promo is not None else None,
                    "promo_max_price": str(promo) if promo is not None else None,
                    "in_stock": v.in_stock,
                    "promotions": [b for b in d["promotions"] if b["variant_ids"] is None or v.pk in b["variant_ids"]],
                    "variant_id": v.pk,
                    "variant_label": " ".join(v.options.values()),
                })
        if low is not None:
            rows = [r for r in rows if Decimal(r["min_price"]) >= low]
        if high is not None:
            rows = [r for r in rows if Decimal(r["min_price"]) <= high]
        ordering = request.query_params.get("ordering")
        if ordering in ("price", "-price"):  # entre variantes, de la más barata a la más cara (o al revés)
            rows.sort(key=lambda r: Decimal(r["min_price"]), reverse=ordering == "-price")
        page = self.paginate_queryset(rows)
        return self.get_paginated_response(page)

    @action(detail=False, url_path="suggest")
    def suggest(self, request):
        """GET /products/suggest/?q=actron 4 → hasta 10 opciones para el texto predictivo del buscador.

        Cada variante sale como su propia opción («Actron 400 mg / 10 cápsulas») con su `variant_id`, para
        abrir el producto con esa variante ya elegida. Si lo escrito también nombra una variante
        («actron 400»), solo salen las que coinciden. Un producto sin opciones sale una sola vez.
        """
        text = request.query_params.get("q", "").strip()[:60]
        if len(text) < 2:
            return Response([])
        top = fuzzy.rank(text, limit=8)
        by_id = {e["id"]: e for e in top}
        products = {p.id: p for p in self.get_queryset().filter(id__in=by_id)}
        context = self.get_serializer_context()
        listed = {d["id"]: d for d in ProductListSerializer(products.values(), many=True, context=context).data}
        q_tokens = fuzzy.tokens(text)
        request_obj = context.get("request")
        rows = []
        for entry in top:
            product, d = products.get(entry["id"]), listed.get(entry["id"])
            if product is None or d is None:
                continue
            variants = [v for v in product.variants.all() if v.is_active]
            base = {
                "name": d["name"], "slug": d["slug"], "brand": d["brand"], "substance": entry["substance"],
                "image": d["image"], "price": d["promo_min_price"] or d["min_price"],
                "variant_id": None, "variant_label": "",
            }
            with_options = [v for v in variants if v.options]
            if not with_options:
                rows.append(base)
                continue
            scored = [(fuzzy.variant_matches(q_tokens, v.label), v) for v in with_options]
            best = max(score for score, _ in scored)
            chosen = [v for score, v in scored if score > 0] if best > 0 else [v for _, v in scored]
            images = list(product.images.all())
            for v in chosen:
                own = next((i for i in images if i.variant_id == v.pk), None)
                rows.append({
                    **base,
                    "image": file_url(request_obj, own.image) if own else d["image"],
                    "price": str(v.price),
                    "variant_id": v.pk,
                    "variant_label": " ".join(v.options.values()),
                })
        return Response(rows[:10])


# --------------------------------------------------------------------------- #
# Personal (requiere sesión y permisos del rol)
# --------------------------------------------------------------------------- #


class ProtectedDeleteMixin:
    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError:
            raise serializers.ValidationError(
                "No se puede eliminar porque tiene información relacionada "
                "(productos, existencias o pedidos). Desactívalo en su lugar."
            )


class CategoryStaffViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    queryset = Category.objects.select_related("parent")
    serializer_class = CategorySerializer
    permission_classes = [ModelPermissions]


class ProductStaffViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    """?search= ?category=<id> ?is_active=true|false"""

    queryset = Product.objects.select_related("category").prefetch_related("variants", "images")
    serializer_class = ProductSerializer
    permission_classes = [ModelPermissions]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        if text := params.get("search"):
            qs = qs.filter(
                Q(name__icontains=text) | Q(active_substance__icontains=text) | Q(laboratory__icontains=text)
                | Q(variants__barcode__icontains=text) | Q(variants__sku__icontains=text)
            ).distinct()
        if category := params.get("category"):
            qs = qs.filter(category_id=category)
        if params.get("is_active") in ("true", "false"):
            qs = qs.filter(is_active=params["is_active"] == "true")
        return qs

    @action(
        detail=True, methods=["post"], url_path="set-options",
        permission_classes=[require_perm("catalogo.change_product"), require_perm("catalogo.change_productvariant")],
    )
    def set_options(self, request, pk=None):
        """POST {option_names: [...], variants: [{id, options}]}: cambia ejes y opciones juntos."""
        product = self.get_object()
        serializer = SetOptionsSerializer(data=request.data, context={"product": product})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            product.option_names = data["option_names"]
            product.save(update_fields=["option_names", "updated_at"])
            new_options = {v["id"]: v["options"] for v in data["variants"]}
            for variant in product.variants.all():
                variant.options = new_options[variant.id]
                variant.save(update_fields=["options", "updated_at"])
        return Response(ProductSerializer(self.get_queryset().get(pk=product.pk), context={"request": request}).data)


class VariantStaffViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    """?product=<id> ?search=<sku>"""

    queryset = ProductVariant.objects.select_related("product")
    serializer_class = VariantSerializer
    permission_classes = [ModelPermissions]

    def get_queryset(self):
        qs = super().get_queryset()
        if product := self.request.query_params.get("product"):
            qs = qs.filter(product_id=product)
        if text := self.request.query_params.get("search"):
            qs = qs.filter(sku__icontains=text)
        return qs


class ImageStaffViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    """Acepta multipart/form-data para subir la imagen. ?product=<id>"""

    queryset = ProductImage.objects.all()
    serializer_class = ProductImageSerializer
    permission_classes = [ModelPermissions]

    def get_queryset(self):
        qs = super().get_queryset()
        if product := self.request.query_params.get("product"):
            qs = qs.filter(product_id=product)
        return qs


class StockMovementStaffViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Historial de inventario: solo listar y crear. ?variant=<id>"""

    queryset = StockMovement.objects.select_related("variant")
    serializer_class = StockMovementSerializer
    permission_classes = [ModelPermissions]

    def get_queryset(self):
        qs = super().get_queryset()
        if variant := self.request.query_params.get("variant"):
            qs = qs.filter(variant_id=variant)
        return qs
