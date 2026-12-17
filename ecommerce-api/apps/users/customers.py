"""Sección «Clientes» del panel: quién compra, cuánto y con qué frecuencia.

Solo lectura. Los segmentos se calculan al vuelo (no se guardan), así que siempre reflejan los
pedidos actuales:

- Sin compras:  no tiene pedidos (sin contar cancelados).
- Inactivo:     su último pedido fue hace más de INACTIVE_DAYS días.
- VIP:          3 o más pedidos y un gasto dentro del 10 % más alto de quienes han comprado.
- Recurrente:   2 o más pedidos.
- Nuevo:        un solo pedido reciente.
Además, «carrito abandonado» marca a quien tiene productos en el carrito sin moverlos las horas
que configure la tienda.
"""
from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, DecimalField, Max, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import require_perm
from apps.pedidos.models import Order, OrderItem
from apps.tienda.models import ConfiguracionTienda

from .models import CREDIT_CHOICES, CustomerProfile, User
from .serializers import check_password_strength
from .services import register_customer

INACTIVE_DAYS = 90
VIP_MIN_ORDERS = 3
VIP_TOP_SHARE = 0.10
ZERO = Decimal("0.00")

SEGMENTS = {
    "none": "Sin compras",
    "inactive": "Inactivo",
    "vip": "VIP",
    "recurrent": "Recurrente",
    "new": "Nuevo",
}
ORDERINGS = {
    "-total_spent": lambda r: r["total_spent"],
    "-orders": lambda r: r["orders_count"],
    "-last_order": lambda r: r["last_order_at"] or r["joined"].replace(year=1900),
    "-joined": lambda r: r["joined"],
    "name": lambda r: r["name"].lower(),
}


def _live_orders():
    """Pedidos que cuentan como compra (los cancelados no)."""
    return ~Q(user__orders__status=Order.Status.CANCELLED)


def _annotated():
    live = Q(user__orders__isnull=False) & _live_orders()
    return (
        CustomerProfile.objects.select_related("user")
        .annotate(
            orders_count=Count("user__orders", filter=live, distinct=True),
            total_spent=Coalesce(
                Sum("user__orders__total", filter=live),
                Value(ZERO), output_field=DecimalField(max_digits=12, decimal_places=2),
            ),
            last_order_at=Max("user__orders__created_at", filter=live),
            cart_items=Count("user__cart__items", distinct=True),
            cart_changed_at=Max("user__cart__items__updated_at"),
        )
    )


def _vip_threshold(rows):
    spends = sorted((r["total_spent"] for r in rows if r["orders_count"] >= VIP_MIN_ORDERS), reverse=True)
    if not spends:
        return None
    return spends[max(0, int(len(spends) * VIP_TOP_SHARE + 0.9999) - 1)]


def _segment(r, now, vip_min):
    if r["orders_count"] == 0:
        return "none"
    if r["last_order_at"] < now - timedelta(days=INACTIVE_DAYS):
        return "inactive"
    if vip_min is not None and r["orders_count"] >= VIP_MIN_ORDERS and r["total_spent"] >= vip_min:
        return "vip"
    return "recurrent" if r["orders_count"] >= 2 else "new"


def _row(p):
    return {
        "id": p.id,
        "name": p.user.full_name or p.user.email,
        "email": p.user.email,
        "phone": p.user.phone,
        "joined": p.user.created_at,
        "is_active": p.user.is_active,
        "accepts_marketing": p.accepts_marketing,
        "credit_days": p.credit_days,
        "orders_count": p.orders_count,
        "total_spent": p.total_spent,
        "last_order_at": p.last_order_at,
        "cart_items": p.cart_items,
        "cart_changed_at": p.cart_changed_at,
    }


def _decorate(rows, now, abandoned_after):
    vip_min = _vip_threshold(rows)
    for r in rows:
        r["segment"] = _segment(r, now, vip_min)
        r["segment_label"] = SEGMENTS[r["segment"]]
        r["abandoned_cart"] = bool(r["cart_items"] and r["cart_changed_at"] and r["cart_changed_at"] < abandoned_after)
    return rows


def _public(r):
    out = {k: r[k] for k in (
        "id", "name", "email", "phone", "joined", "is_active", "accepts_marketing", "credit_days", "orders_count",
        "last_order_at", "segment", "segment_label", "abandoned_cart",
    )}
    out["total_spent"] = f"{r['total_spent']:.2f}"
    return out


class Pagination(PageNumberPagination):
    page_size = 20


class CustomerCreateSerializer(serializers.Serializer):
    """Alta de un cliente hecha por el Administrador (sin que la persona se registre)."""

    email = serializers.EmailField(max_length=254)
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    credit_days = serializers.ChoiceField(choices=[c for c, _ in CREDIT_CHOICES], required=False, default=0)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Ya existe una cuenta con este correo.")
        return value

    def validate_password(self, value):
        check_password_strength(value)
        return value


class CustomerCreditSerializer(serializers.Serializer):
    credit_days = serializers.ChoiceField(choices=[c for c, _ in CREDIT_CHOICES])

    def validate_credit_days(self, value):
        return int(value)


class CustomerListView(APIView):
    """GET /api/auth/admin/customers/

    ?search= (nombre, correo o teléfono)  ?segment=none|inactive|vip|recurrent|new|abandoned
    ?ordering=-total_spent|-orders|-last_order|-joined|name  ?page=
    POST: el Administrador agrega un cliente (correo, nombre, teléfono y contraseña inicial).
    Devuelve `summary` (conteos por segmento, sin importar el filtro) y la lista paginada.
    """

    permission_classes = [require_perm("users.view_customerprofile")]

    def post(self, request):
        """POST /api/auth/admin/customers/ — da de alta a un cliente con contraseña inicial."""
        if not request.user.has_perm("users.add_customerprofile"):
            raise PermissionDenied("No tienes permiso para agregar clientes.")
        ser = CustomerCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        user = register_customer(
            email=data["email"], password=data["password"],
            first_name=data["first_name"].strip(), last_name=data["last_name"].strip(), phone=data["phone"].strip(),
        )
        if data["credit_days"]:
            user.customer_profile.credit_days = data["credit_days"]
            user.customer_profile.save(update_fields=["credit_days", "updated_at"])
        return Response(
            {"id": user.customer_profile.pk, "email": user.email, "first_name": user.first_name,
             "last_name": user.last_name, "phone": user.phone},
            status=201,
        )

    def get(self, request):
        now = timezone.now()
        hours = ConfiguracionTienda.load().abandoned_cart_hours
        qs = _annotated()
        if s := request.query_params.get("search", "").strip():
            qs = qs.filter(
                Q(user__first_name__icontains=s) | Q(user__last_name__icontains=s)
                | Q(user__email__icontains=s) | Q(user__phone__icontains=s)
            )
        everyone = _decorate([_row(p) for p in _annotated()], now, now - timedelta(hours=hours))
        summary = {key: sum(1 for r in everyone if r["segment"] == key) for key in SEGMENTS}
        summary["abandoned"] = sum(1 for r in everyone if r["abandoned_cart"])
        summary["total"] = len(everyone)

        ids = set(qs.values_list("id", flat=True))
        rows = [r for r in everyone if r["id"] in ids]
        seg = request.query_params.get("segment")
        if seg == "abandoned":
            rows = [r for r in rows if r["abandoned_cart"]]
        elif seg in SEGMENTS:
            rows = [r for r in rows if r["segment"] == seg]
        key = ORDERINGS.get(request.query_params.get("ordering", ""), ORDERINGS["-joined"])
        rows.sort(key=key, reverse=request.query_params.get("ordering", "-joined") != "name")

        paginator = Pagination()
        page = paginator.paginate_queryset([_public(r) for r in rows], request)
        data = paginator.get_paginated_response(page).data
        data["summary"] = summary
        return Response(data)


class CustomerDetailView(APIView):
    """GET /api/auth/admin/customers/<id>/ — datos, resumen de compras, direcciones y pedidos."""

    permission_classes = [require_perm("users.view_customerprofile")]

    def patch(self, request, pk):
        """PATCH {credit_days: 0|15|30|60} — el Administrador autoriza (o quita) el crédito del cliente."""
        if not request.user.has_perm("users.change_customerprofile"):
            raise PermissionDenied("No tienes permiso para modificar clientes.")
        profile = CustomerProfile.objects.filter(pk=pk).first()
        if profile is None:
            raise NotFound("Cliente no encontrado.")
        ser = CustomerCreditSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        profile.credit_days = ser.validated_data["credit_days"]
        profile.save(update_fields=["credit_days", "updated_at"])
        return self.get(request, pk)

    def get(self, request, pk):
        now = timezone.now()
        hours = ConfiguracionTienda.load().abandoned_cart_hours
        profile = _annotated().filter(pk=pk).first()
        if profile is None:
            raise NotFound("Cliente no encontrado.")
        everyone = _decorate([_row(p) for p in _annotated()], now, now - timedelta(hours=hours))
        row = next(r for r in everyone if r["id"] == profile.id)
        user = profile.user

        orders = Order.objects.filter(customer=user).order_by("-created_at")
        live = orders.exclude(status=Order.Status.CANCELLED)
        count = row["orders_count"]
        top = (
            OrderItem.objects.filter(order__in=live, is_gift=False)
            .values("product_name").annotate(units=Sum("quantity")).order_by("-units", "product_name")[:5]
        )
        favorite = live.values("payment_method").annotate(n=Count("id")).order_by("-n", "payment_method").first()
        methods = dict(Order.PaymentMethod.choices)
        stats = {
            "orders_count": count,
            "cancelled_count": orders.filter(status=Order.Status.CANCELLED).count(),
            "total_spent": f"{row['total_spent']:.2f}",
            "average_ticket": f"{(row['total_spent'] / count if count else ZERO):.2f}",
            "first_order_at": live.order_by("created_at").values_list("created_at", flat=True).first(),
            "last_order_at": row["last_order_at"],
            "favorite_payment": methods.get(favorite["payment_method"]) if favorite else None,
            "top_products": [{"name": t["product_name"], "units": t["units"]} for t in top],
        }
        addresses = [
            {
                "id": a.id, "label": a.label, "recipient_name": a.recipient_name, "phone": a.phone,
                "street": a.street, "exterior_number": a.exterior_number, "interior_number": a.interior_number,
                "neighborhood": a.neighborhood, "city": a.city, "state": a.state,
                "postal_code": a.postal_code, "references": a.references, "is_default": a.is_default,
            }
            for a in profile.addresses.filter(is_active=True)
        ]
        recent = [
            {
                "number": o.number, "created_at": o.created_at, "status": o.status,
                "status_label": o.get_status_display(), "payment_status": o.payment_status,
                "total": f"{o.total:.2f}",
            }
            for o in orders[:20]
        ]
        return Response({
            **_public(row),
            "stats": stats,
            "addresses": addresses,
            "orders": recent,
            "cart_items": row["cart_items"],
        })
