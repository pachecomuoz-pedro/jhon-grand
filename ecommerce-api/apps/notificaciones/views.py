from django.db.models import Q
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.permissions import ModelPermissions, require_perm
from apps.users.models import User
from apps.users.roles import Role

from . import services
from .models import Campaign, Notification
from .serializers import (
    CampaignCreateSerializer,
    CampaignSerializer,
    CustomerLookupSerializer,
    NotificationSerializer,
)
from .services import CampaignError


class MyNotificationViewSet(mixins.ListModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Avisos del usuario autenticado.

    GET    /                 ?unread=1 para ver solo las no leídas
    GET    unread-count/     {count}: lo consulta la campana
    POST   <id>/read/        marca una como leída
    POST   read-all/         marca todas como leídas
    DELETE <id>/             la quita de su lista
    """

    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        qs = Notification.objects.filter(user=self.request.user)
        if self.request.query_params.get("unread") in ("1", "true"):
            qs = qs.filter(read_at__isnull=True)
        return qs

    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        return Response({"count": services.unread_count(request.user)})

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        services.mark_all_read(request.user)
        return Response({"count": 0})

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        notification = self.get_object()
        services.mark_read(request.user, notification.pk)
        notification.refresh_from_db()
        return Response(NotificationSerializer(notification).data)


class StaffCampaignViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                           viewsets.GenericViewSet):
    """Avisos personalizados del personal (solo Administrador).

    GET  /admin/campaigns/                          historial
    POST /admin/campaigns/                          enviar {title, body, link?, audience, promotional?, user_ids?}
    GET  /admin/campaigns/audience/?audience=&promotional=   cuántos lo recibirían
    GET  /admin/campaigns/customers/?search=        buscar clientes para elegirlos a mano
    """

    queryset = Campaign.objects.select_related("created_by")
    serializer_class = CampaignSerializer
    permission_classes = [ModelPermissions]

    def create(self, request, *args, **kwargs):
        serializer = CampaignCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            campaign = services.send_campaign(
                title=data["title"], body=data["body"], link=data["link"], audience=data["audience"],
                promotional=data["promotional"], user_ids=data["user_ids"], by=request.user,
            )
        except CampaignError as e:
            raise ValidationError({"detail": [str(e)]})
        return Response(CampaignSerializer(campaign).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"], permission_classes=[require_perm("notificaciones.add_campaign")])
    def audience(self, request):
        audience = request.query_params.get("audience", "")
        if audience not in Campaign.Audience.values or audience == Campaign.Audience.USERS:
            raise ValidationError({"audience": ["Elige «todos» o «clientes que han comprado»."]})
        promotional = request.query_params.get("promotional", "1") in ("1", "true")
        count = services.audience_queryset(audience, promotional=promotional).count()
        return Response({"count": count})

    @action(detail=False, methods=["get"], permission_classes=[require_perm("notificaciones.add_campaign")])
    def customers(self, request):
        text = request.query_params.get("search", "").strip()
        if len(text) < 2:
            return Response([])
        qs = User.objects.filter(is_active=True, groups__name=Role.CUSTOMER).filter(
            Q(email__icontains=text) | Q(first_name__icontains=text) | Q(last_name__icontains=text)
        ).distinct()[:20]
        return Response(CustomerLookupSerializer(qs, many=True).data)
