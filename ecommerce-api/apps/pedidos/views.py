from django.conf import settings
from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import ModelPermissions, require_perm

from . import services
from apps.users.models import CustomerProfile

from .models import CartItem, Order
from .serializers import (
    AddItemSerializer,
    CartSerializer,
    CheckoutSerializer,
    CouponSerializer,
    MarkPaidSerializer,
    MergeSerializer,
    OrderDetailSerializer,
    OrderListSerializer,
    QuantitySerializer,
    StatusChangeSerializer,
)
from .services import OrderError


class CanBuy(BasePermission):
    """Cliente aprobado y con el correo verificado (el personal no compra desde aquí)."""

    message = "Tu cuenta aún no está aprobada para comprar."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        profile = CustomerProfile.objects.filter(user=user).first()
        if profile is None:
            return True  # personal/otros roles: se rigen por las reglas de siempre
        if profile.approval_status == CustomerProfile.Approval.PENDING:
            self.message = "Tu cuenta está en revisión. Te avisaremos por correo cuando la aprobemos."
        elif profile.approval_status == CustomerProfile.Approval.REJECTED:
            self.message = "Tu solicitud necesita correcciones. Revisa tu correo para volver a enviarla."
        elif not profile.email_verified_at:
            self.message = "Confirma tu correo con el enlace que te enviamos para poder comprar."
        return profile.can_buy


def api_error(error):
    return ValidationError({"detail": error.messages})


def cart_response(request, http_status=status.HTTP_200_OK):
    cart = services.get_cart(request.user)
    return Response(CartSerializer(cart, context={"request": request}).data, status=http_status)


# --------------------------------------------------------------------------- #
# Carrito (cliente autenticado)
# --------------------------------------------------------------------------- #


class CartView(APIView):
    """GET: ver el carrito con precios vigentes. DELETE: vaciarlo."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return cart_response(request)

    def delete(self, request):
        services.get_cart(request.user).items.all().delete()
        return cart_response(request)


class CartItemsView(APIView):
    """POST {variant, quantity=1}: agrega (o suma) una variante al carrito."""

    permission_classes = [CanBuy]

    def post(self, request):
        serializer = AddItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            services.add_to_cart(request.user, **serializer.validated_data)
        except OrderError as e:
            raise api_error(e)
        return cart_response(request, status.HTTP_201_CREATED)


class CartItemDetailView(APIView):
    """PATCH {quantity}: cambia la cantidad. DELETE: quita el artículo."""

    permission_classes = [CanBuy]

    def get_item(self, request, pk):
        item = CartItem.objects.filter(pk=pk, cart__user=request.user).select_related(
            "variant__product__category"
        ).first()
        if item is None:
            raise NotFound()
        return item

    def patch(self, request, pk):
        item = self.get_item(request, pk)
        serializer = QuantitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            services.set_item_quantity(item, serializer.validated_data["quantity"])
        except OrderError as e:
            raise api_error(e)
        return cart_response(request)

    def delete(self, request, pk):
        self.get_item(request, pk).delete()
        return cart_response(request)


class CartCouponView(APIView):
    """POST {code}: aplica un cupón al carrito. DELETE: lo quita."""

    permission_classes = [CanBuy]

    def post(self, request):
        serializer = CouponSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            services.apply_coupon(request.user, serializer.validated_data["code"])
        except OrderError as e:
            raise api_error(e)
        return cart_response(request)

    def delete(self, request):
        services.remove_coupon(request.user)
        return cart_response(request)


class CartMergeView(APIView):
    """POST {items: [{variant, quantity}]}: une el carrito de invitado con el del cliente."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = MergeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entries = [(e["variant"], e["quantity"]) for e in serializer.validated_data["items"]]
        if CanBuy().has_permission(request, self):  # una cuenta en revisión no arma carrito
            services.merge_into_cart(request.user, entries)
        return cart_response(request)


# --------------------------------------------------------------------------- #
# Checkout y pedidos del cliente
# --------------------------------------------------------------------------- #


def orders_queryset():
    return Order.objects.prefetch_related("items", "history__changed_by")


class CheckoutView(APIView):
    """POST {fulfillment, payment_method, address?, notes?}: convierte el carrito en pedido."""

    permission_classes = [CanBuy]

    def post(self, request):
        serializer = CheckoutSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        try:
            order = services.create_order(request.user, **serializer.validated_data)
        except OrderError as e:
            raise api_error(e)
        order = orders_queryset().get(pk=order.pk)
        return Response(OrderDetailSerializer(order).data, status=status.HTTP_201_CREATED)


class MyOrderViewSet(viewsets.ReadOnlyModelViewSet):
    """Pedidos del cliente autenticado. POST orders/<número>/cancel/ mientras estén pendientes."""

    permission_classes = [IsAuthenticated]
    lookup_field = "number"

    def get_queryset(self):
        return orders_queryset().filter(customer=self.request.user)

    def get_serializer_class(self):
        return OrderListSerializer if self.action == "list" else OrderDetailSerializer

    @action(detail=True, methods=["post"])
    def cancel(self, request, number=None):
        order = self.get_object()
        try:
            services.customer_cancel(order, request.user)
        except OrderError as e:
            raise api_error(e)
        return Response(OrderDetailSerializer(self.get_queryset().get(pk=order.pk)).data)


# --------------------------------------------------------------------------- #
# Pedidos del personal
# --------------------------------------------------------------------------- #


class StaffOrderViewSet(viewsets.ReadOnlyModelViewSet):
    """?status= ?payment_status= ?fulfillment= ?search=<número, nombre o correo>

    Los cambios (estado, pago) van por acciones que validan las reglas del negocio.
    """

    queryset = orders_queryset()
    permission_classes = [ModelPermissions]
    lookup_field = "number"

    def get_serializer_class(self):
        return OrderListSerializer if self.action == "list" else OrderDetailSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        for field in ("status", "payment_status", "fulfillment"):
            if params.get(field):
                qs = qs.filter(**{field: params[field]})
        if text := params.get("search"):
            qs = qs.filter(
                Q(number__icontains=text) | Q(customer_name__icontains=text) | Q(customer_email__icontains=text)
            )
        return qs

    def detail_response(self, order):
        return Response(OrderDetailSerializer(self.get_queryset().get(pk=order.pk)).data)

    @action(detail=True, methods=["post"], url_path="status",
            permission_classes=[require_perm("pedidos.change_order")])
    def set_status(self, request, number=None):
        """POST {status, note?}"""
        order = self.get_object()
        serializer = StatusChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            order = services.change_status(
                order, serializer.validated_data["status"], by=request.user,
                note=serializer.validated_data["note"],
            )
        except OrderError as e:
            raise api_error(e)
        return self.detail_response(order)

    @action(detail=True, methods=["post"], url_path="mark-paid",
            permission_classes=[require_perm("pedidos.change_order")])
    def mark_paid(self, request, number=None):
        order = self.get_object()
        body = MarkPaidSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            order = services.mark_paid(order, by=request.user, settled_via=body.validated_data["settled_via"])
        except OrderError as e:
            raise api_error(e)
        return self.detail_response(order)


class CreditListView(APIView):
    """GET /api/pedidos/admin/credits/ — pedidos a crédito que aún no se pagan (lista aparte de Pagos).

    ?search= (pedido, nombre o correo)  ?overdue=1 (solo vencidos)  ?page=
    Devuelve `summary` (total por cobrar y vencido) y la lista, de la fecha límite más próxima a la más lejana.
    Al marcar el pedido como pagado (POST orders/<número>/mark-paid/) sale de aquí y pasa al registro de Pagos.
    """

    permission_classes = [require_perm("pedidos.view_order")]

    def get(self, request):
        today = timezone.localdate()
        qs = Order.objects.filter(
            payment_method=Order.PaymentMethod.CREDIT, payment_status=Order.PaymentStatus.PENDING
        ).exclude(status=Order.Status.CANCELLED)
        if text := request.query_params.get("search"):
            qs = qs.filter(
                Q(number__icontains=text) | Q(customer_name__icontains=text) | Q(customer_email__icontains=text)
            )
        totals = qs.aggregate(
            pending=Sum("total"), overdue=Sum("total", filter=Q(credit_due_date__lt=today)),
            overdue_count=Count("id", filter=Q(credit_due_date__lt=today)),
        )
        summary = {
            "count": qs.count(),
            "pending_amount": f"{(totals['pending'] or 0):.2f}",
            "overdue_amount": f"{(totals['overdue'] or 0):.2f}",
            "overdue_count": totals["overdue_count"] or 0,
        }
        if request.query_params.get("overdue") in ("1", "true"):
            qs = qs.filter(credit_due_date__lt=today)
        qs = qs.order_by("credit_due_date", "created_at")
        paginator = PageNumberPagination()
        paginator.page_size = settings.REST_FRAMEWORK.get("PAGE_SIZE", 20)
        page = paginator.paginate_queryset(qs, request)
        rows = [
            {
                "number": o.number, "customer_name": o.customer_name, "customer_email": o.customer_email,
                "total": f"{o.total:.2f}", "created_at": o.created_at, "status": o.status,
                "credit_days": o.credit_days, "credit_due_date": o.credit_due_date,
                "days_left": (o.credit_due_date - today).days if o.credit_due_date else None,
                "overdue": bool(o.credit_due_date and o.credit_due_date < today),
            }
            for o in page
        ]
        return Response({"count": paginator.page.paginator.count, "next": None, "previous": None,
                         "summary": summary, "results": rows})
