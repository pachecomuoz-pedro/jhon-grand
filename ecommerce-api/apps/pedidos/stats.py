"""Estadísticas de ventas para el inicio del panel."""
from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import ParseError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import require_perm

from .models import Order, OrderItem

PERIODS = (7, 30, 90)
ZERO = Decimal("0.00")


def money(value):
    return f"{Decimal(value).quantize(Decimal('0.01')):.2f}"


def start_of(day):
    return timezone.make_aware(datetime.combine(day, time.min))


class StatsView(APIView):
    """GET /api/pedidos/admin/stats/?days=7|30|90

    "Ventas" = suma del total de los pedidos NO cancelados. Se compara contra el periodo anterior
    de la misma duración. Los días se cuentan en la zona horaria de la tienda.
    """

    permission_classes = [require_perm("pedidos.view_order")]

    def get(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            raise ParseError("days debe ser un número.")
        if days not in PERIODS:
            raise ParseError(f"days debe ser uno de: {', '.join(map(str, PERIODS))}.")

        today = timezone.localdate()
        first_day = today - timedelta(days=days - 1)
        prev_first_day = first_day - timedelta(days=days)

        rows = Order.objects.filter(created_at__gte=start_of(prev_first_day)).values_list(
            "created_at", "status", "total", "payment_status", "fulfillment", "payment_method"
        )

        period = {"orders": 0, "sales": ZERO}
        previous = {"orders": 0, "sales": ZERO}
        daily = {first_day + timedelta(days=i): {"orders": 0, "sales": ZERO} for i in range(days)}
        by_status = defaultdict(int)
        by_fulfillment = defaultdict(int)
        by_payment = defaultdict(int)
        collected = ZERO
        to_collect = ZERO

        for created_at, status, total, payment_status, fulfillment, method in rows:
            day = timezone.localtime(created_at).date()
            cancelled = status == Order.Status.CANCELLED
            if day < first_day:
                if not cancelled:
                    previous["orders"] += 1
                    previous["sales"] += total
                continue
            by_status[status] += 1
            if cancelled:
                continue
            period["orders"] += 1
            period["sales"] += total
            daily[day]["orders"] += 1
            daily[day]["sales"] += total
            by_fulfillment[fulfillment] += 1
            by_payment[method] += 1
            if payment_status == Order.PaymentStatus.PAID:
                collected += total
            elif payment_status == Order.PaymentStatus.PENDING:
                to_collect += total

        average = period["sales"] / period["orders"] if period["orders"] else ZERO
        top = (
            OrderItem.objects.filter(order__created_at__gte=start_of(first_day))
            .exclude(order__status=Order.Status.CANCELLED)
            .values("product_name")
            .annotate(quantity=Sum("quantity"), revenue=Sum("line_total"))
            .order_by("-revenue", "product_name")[:5]
        )

        data = {
            "days": days,
            "today": {"orders": daily[today]["orders"], "sales": money(daily[today]["sales"])},
            "period": {
                "orders": period["orders"], "sales": money(period["sales"]), "average_ticket": money(average),
                "collected": money(collected), "to_collect": money(to_collect),
            },
            "previous": {"orders": previous["orders"], "sales": money(previous["sales"])},
            "daily": [
                {"date": d.isoformat(), "orders": v["orders"], "sales": money(v["sales"])}
                for d, v in sorted(daily.items())
            ],
            "by_status": dict(by_status),
            "by_fulfillment": dict(by_fulfillment),
            "by_payment_method": dict(by_payment),
            "top_products": [
                {"name": t["product_name"], "quantity": t["quantity"], "revenue": money(t["revenue"])} for t in top
            ],
            "low_stock": self.low_stock(request),
        }
        return Response(data)

    @staticmethod
    def low_stock(request):
        """Variantes por agotarse; solo para quien puede ver el catálogo."""
        if not request.user.has_perm("catalogo.view_productvariant"):
            return None
        from apps.catalogo.models import ProductVariant
        from apps.tienda.models import ConfiguracionTienda

        threshold = ConfiguracionTienda.load().low_stock_threshold
        qs = ProductVariant.objects.filter(
            track_inventory=True, is_active=True, product__is_active=True, stock__lte=threshold
        )
        items = [
            {
                "id": v.id, "product_id": v.product_id, "name": v.product.name,
                "variant": " / ".join(str(x) for x in v.options.values()), "sku": v.sku, "stock": v.stock,
            }
            for v in qs.select_related("product").order_by("stock", "product__name")[:8]
        ]
        return {"threshold": threshold, "out_of_stock": qs.filter(stock=0).count(), "items": items}
