import logging

from django.db.models import Q
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import ModelPermissions, require_perm
from apps.pedidos.models import Order

from . import ledger, services, stripe_client
from .models import Payment, SavedCard
from .serializers import (
    AddCardSerializer, ConfirmSerializer, PayOrderSerializer, PaymentSerializer,
    RefundInputSerializer, RefundSerializer, SavedCardSerializer, StaffPaymentSerializer,
)
from .services import PaymentError

log = logging.getLogger(__name__)


def api_error(error):
    return ValidationError({"detail": error.messages})


# --------------------------------------------------------------------------- #
# Tarjetas guardadas del cliente
# --------------------------------------------------------------------------- #


class CardListView(APIView):
    """GET: mis tarjetas. POST {payment_method_id, make_default?}: registrar una ya confirmada en Stripe."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        cards = SavedCard.objects.filter(user=request.user, is_active=True).order_by("-is_default", "-created_at")
        return Response(SavedCardSerializer(cards, many=True).data)

    def post(self, request):
        serializer = AddCardSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            card = services.save_card_from_stripe(
                request.user, serializer.validated_data["payment_method_id"],
                make_default=serializer.validated_data["make_default"],
            )
        except PaymentError as e:
            raise api_error(e)
        card.refresh_from_db()
        return Response(SavedCardSerializer(card).data, status=status.HTTP_201_CREATED)


class SetupIntentView(APIView):
    """POST: client_secret para que Stripe.js guarde una tarjeta sin cobrar."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            return Response(services.create_setup_intent(request.user), status=status.HTTP_201_CREATED)
        except PaymentError as e:
            raise api_error(e)


class CardDetailView(APIView):
    """DELETE: quitar la tarjeta. POST .../default/: marcarla como principal."""

    permission_classes = [IsAuthenticated]

    def get_card(self, request, pk):
        card = SavedCard.objects.filter(pk=pk, user=request.user, is_active=True).first()
        if card is None:
            raise NotFound()
        return card

    def delete(self, request, pk):
        try:
            services.remove_card(self.get_card(request, pk))
        except PaymentError as e:
            raise api_error(e)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CardDefaultView(CardDetailView):
    def post(self, request, pk):
        card = services.set_default_card(self.get_card(request, pk))
        return Response(SavedCardSerializer(card).data)


# --------------------------------------------------------------------------- #
# Cobro de un pedido
# --------------------------------------------------------------------------- #


def get_own_order(request, number):
    order = Order.objects.filter(number=number, customer=request.user).first()
    if order is None:
        raise NotFound()
    return order


class PayOrderView(APIView):
    """POST {saved_card?, save_card?}: inicia el cobro. Devuelve client_secret para Stripe.js."""

    permission_classes = [IsAuthenticated]

    def post(self, request, number):
        order = get_own_order(request, number)
        serializer = PayOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        card = None
        if serializer.validated_data["saved_card"] is not None:
            card = SavedCard.objects.filter(
                pk=serializer.validated_data["saved_card"], user=request.user, is_active=True
            ).first()
            if card is None:
                raise ValidationError({"saved_card": "La tarjeta no existe."})
        try:
            payment, secret = services.start_payment(
                request.user, order, saved_card=card, save_card=serializer.validated_data["save_card"]
            )
        except PaymentError as e:
            raise api_error(e)
        data = PaymentSerializer(payment).data
        data["client_secret"] = secret
        return Response(data, status=status.HTTP_201_CREATED)


class ConfirmPaymentView(APIView):
    """POST {payment_intent_id}: tras confirmar en el navegador, consulta el resultado real a Stripe."""

    permission_classes = [IsAuthenticated]

    def post(self, request, number):
        order = get_own_order(request, number)
        serializer = ConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = Payment.objects.filter(
            order=order, user=request.user, stripe_payment_intent_id=serializer.validated_data["payment_intent_id"]
        ).first()
        if payment is None:
            raise NotFound()
        try:
            payment = services.sync_payment(payment.stripe_payment_intent_id) or payment
        except PaymentError as e:
            raise api_error(e)
        return Response(PaymentSerializer(payment).data)


class MyPaymentListView(APIView):
    """Historial de mis pagos con tarjeta. ?order=<número>"""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Payment.objects.filter(user=request.user).select_related("order")
        if number := request.query_params.get("order"):
            qs = qs.filter(order__number=number)
        return Response(PaymentSerializer(qs, many=True).data)


# --------------------------------------------------------------------------- #
# Webhook de Stripe
# --------------------------------------------------------------------------- #


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def webhook(request):
    """Stripe avisa aquí. La firma se verifica sobre el cuerpo crudo; sin firma válida, 400."""
    try:
        event = stripe_client.construct_event(request.body, request.META.get("HTTP_STRIPE_SIGNATURE", ""))
    except Exception:  # noqa: BLE001 - firma inválida, cuerpo corrupto o Stripe sin configurar
        return Response({"detail": "Firma inválida."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        services.handle_event(event)
    except Exception:  # noqa: BLE001
        log.exception("Error procesando el evento %s", event.get("id"))
        return Response({"detail": "Error al procesar."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    return Response({"received": True})


# --------------------------------------------------------------------------- #
# Panel del personal
# --------------------------------------------------------------------------- #


def filter_payments(qs, params):
    """Filtros comunes del historial de pagos con tarjeta (los usa la lista y el registro unificado)."""
    if params.get("status"):
        qs = qs.filter(status=params["status"])
    if params.get("order"):
        qs = qs.filter(order__number=params["order"])
    if params.get("date_from"):
        qs = qs.filter(created_at__date__gte=params["date_from"])
    if params.get("date_to"):
        qs = qs.filter(created_at__date__lte=params["date_to"])
    if text := params.get("search"):
        qs = qs.filter(
            Q(order__number__icontains=text) | Q(user__email__icontains=text)
            | Q(user__first_name__icontains=text) | Q(user__last_name__icontains=text)
            | Q(card_last4=text)
        )
    return qs


class StaffPaymentViewSet(mixins.RetrieveModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """?status= ?order=<número> ?search=<correo, nombre, pedido, últimos 4> ?date_from= ?date_to="""

    queryset = Payment.objects.select_related("order", "user").prefetch_related("refunds__created_by")
    serializer_class = StaffPaymentSerializer
    permission_classes = [ModelPermissions]

    def get_queryset(self):
        return filter_payments(super().get_queryset(), self.request.query_params)

    @action(detail=True, methods=["post"], permission_classes=[require_perm("pagos.add_refund")])
    def refund(self, request, pk=None):
        """POST {amount?, reason?, note?}: sin monto reembolsa todo lo que falte."""
        payment = self.get_object()
        serializer = RefundInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            services.refund_payment(payment, by=request.user, **serializer.validated_data)
        except PaymentError as e:
            raise api_error(e)
        return Response(self.get_serializer(self.get_queryset().get(pk=payment.pk)).data)


class PaymentLedgerView(APIView):
    """GET /api/pagos/admin/registro/ — todos los pagos en una sola lista: tarjeta, transferencia y efectivo.

    Las filas de tarjeta son los intentos de cobro (`Payment`); las de transferencia y efectivo son los
    pedidos con ese método (su estado de pago lo marca el personal en el pedido).
    Filtros: ?method=card|transfer|cash  ?status=  ?search=  ?date_from=  ?date_to=  ?page=
    """

    permission_classes = [require_perm("pagos.view_payment")]

    def get(self, request):
        data = ledger.build(request.query_params, StaffPaymentSerializer, request)
        return Response(data)
