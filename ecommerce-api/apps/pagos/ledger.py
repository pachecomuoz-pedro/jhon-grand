"""Registro unificado de pagos: tarjeta (intentos de Stripe) + transferencia y efectivo (pedidos)."""
from django.conf import settings
from django.db.models import Q

from apps.pedidos.models import Order

from .models import Payment

PAGE_SIZE = settings.REST_FRAMEWORK.get("PAGE_SIZE", 20)
CARD, CASH, TRANSFER, CREDIT = "card", "cash", "transfer", "credit"
METHOD_LABELS = {CARD: "Tarjeta", CASH: "Efectivo", TRANSFER: "Transferencia", CREDIT: "Crédito"}
SETTLED_LABELS = {"transfer": "Transferencia", "cash": "Efectivo", "other": "Otro"}

# Estado del filtro → estados de tarjeta / estado de pago del pedido (transferencia y efectivo).
CARD_STATUS_ALIASES = {"pending": [Payment.Status.REQUIRES_PAYMENT_METHOD, Payment.Status.REQUIRES_ACTION, Payment.Status.PROCESSING]}
ORDER_STATUS = {
    "succeeded": dict(payment_status=Order.PaymentStatus.PAID),
    "refunded": dict(payment_status=Order.PaymentStatus.REFUNDED),
    "pending": dict(payment_status=Order.PaymentStatus.PENDING, _active=True),
    "processing": dict(payment_status=Order.PaymentStatus.PENDING, _active=True),
    "requires_payment_method": dict(payment_status=Order.PaymentStatus.PENDING, _active=True),
    "canceled": dict(payment_status=Order.PaymentStatus.PENDING, status=Order.Status.CANCELLED),
}


def _orders(params):
    if params.get("method") == CARD:
        return Order.objects.none()
    # Un pedido a crédito entra aquí solo cuando ya se pagó (o se reembolsó): mientras se debe vive en «Créditos».
    qs = Order.objects.filter(
        Q(payment_method__in=[Order.PaymentMethod.CASH, Order.PaymentMethod.TRANSFER])
        | Q(payment_method=Order.PaymentMethod.CREDIT, payment_status__in=[Order.PaymentStatus.PAID, Order.PaymentStatus.REFUNDED])
    )
    if params.get("method") in (CASH, TRANSFER, CREDIT):
        qs = qs.filter(payment_method=params["method"])
    if params.get("order"):
        qs = qs.filter(number=params["order"])
    if params.get("date_from"):
        qs = qs.filter(created_at__date__gte=params["date_from"])
    if params.get("date_to"):
        qs = qs.filter(created_at__date__lte=params["date_to"])
    if text := params.get("search"):
        qs = qs.filter(
            Q(number__icontains=text) | Q(customer_email__icontains=text) | Q(customer_name__icontains=text)
        )
    if status := params.get("status"):
        rule = ORDER_STATUS.get(status)
        if rule is None:
            return qs.none()  # «rechazado», «reembolso parcial»… solo existen en tarjeta
        rule = dict(rule)
        if rule.pop("_active", False):
            qs = qs.exclude(status=Order.Status.CANCELLED)
        qs = qs.filter(**rule)
    return qs.select_related("customer")


def _cards(params, base):
    if params.get("method") in (CASH, TRANSFER, CREDIT):
        return base.none()
    qs = base
    status = params.get("status")
    if status in CARD_STATUS_ALIASES:
        params = {**params.dict(), "status": ""}
        qs = qs.filter(status__in=CARD_STATUS_ALIASES[status])
    from .views import filter_payments

    return filter_payments(qs, params)


def _credit_detail(o):
    if o.payment_method != Order.PaymentMethod.CREDIT:
        return ""
    text = f"Crédito a {o.credit_days} días" if o.credit_days else "Crédito"
    if o.credit_settled_via:
        text += f" · liquidado con {SETTLED_LABELS[o.credit_settled_via].lower()}"
    return text


def _order_row(o):
    """Cómo se ve un pedido de transferencia o efectivo en el registro."""
    if o.payment_status == Order.PaymentStatus.PAID:
        status, label = "succeeded", "Pagado"
    elif o.payment_status == Order.PaymentStatus.REFUNDED:
        status, label = "refunded", "Reembolsado"
    elif o.status == Order.Status.CANCELLED:
        status, label = "canceled", "Pedido cancelado"
    else:
        status, label = "pending", "Pendiente de pago"
    return {
        "key": f"order-{o.pk}",
        "method": o.payment_method,
        "method_display": METHOD_LABELS[o.payment_method],
        "order_number": o.number,
        "customer_name": o.customer_name,
        "customer_email": o.customer_email,
        "amount": str(o.total),
        "currency": "",
        "status": status,
        "status_display": label,
        "refunded_amount": "0.00",
        "detail": _credit_detail(o),
        "created_at": o.created_at,
        "paid_at": o.paid_at,
        "payment": None,
    }


def build(params, staff_serializer, request):
    try:
        page = max(1, int(params.get("page", 1)))
    except ValueError:
        page = 1
    end = page * PAGE_SIZE
    cards = _cards(params, Payment.objects.select_related("order", "user").prefetch_related("refunds__created_by"))
    orders = _orders(params)
    n_cards, n_orders = cards.count(), orders.count()

    rows = []
    for p in cards[:end]:
        data = staff_serializer(p, context={"request": request}).data
        rows.append({
            "key": f"payment-{p.pk}", "method": CARD, "method_display": METHOD_LABELS[CARD],
            "order_number": p.order.number, "customer_name": data["customer_name"],
            "customer_email": data["customer_email"], "amount": str(p.amount), "currency": p.currency,
            "status": p.status, "status_display": p.get_status_display(),
            "refunded_amount": str(p.refunded_amount),
            "detail": f"{p.card_brand.title()} •••• {p.card_last4}".strip() if p.card_last4 else "",
            "created_at": p.created_at, "paid_at": p.paid_at, "payment": data,
        })
    rows += [_order_row(o) for o in orders[:end]]
    rows.sort(key=lambda r: (r["created_at"], r["key"]), reverse=True)
    return {
        "count": n_cards + n_orders,
        "next": None, "previous": None,
        "results": rows[end - PAGE_SIZE:end],
    }
