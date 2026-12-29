from django.shortcuts import get_object_or_404
from rest_framework import mixins, viewsets
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import ModelPermissions

from .models import Banner, ConfiguracionTienda, LegalPage
from .serializers import (
    BannerStaffSerializer,
    ConfiguracionTiendaPublicSerializer,
    ConfiguracionTiendaStaffSerializer,
    LegalPagePublicSerializer,
    LegalPageStaffSerializer,
)


class ConfiguracionPublicaView(APIView):
    """GET /api/tienda/config/ : configuración pública de la tienda (sin login)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        serializer = ConfiguracionTiendaPublicSerializer(
            ConfiguracionTienda.load(), context={"request": request}
        )
        return Response(serializer.data)


class ConfiguracionStaffView(mixins.RetrieveModelMixin, mixins.UpdateModelMixin, GenericAPIView):
    """GET/PATCH /api/tienda/admin/config/ : la única fila de configuración (multipart para logo)."""

    queryset = ConfiguracionTienda.objects.all()
    serializer_class = ConfiguracionTiendaStaffSerializer
    permission_classes = [ModelPermissions]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        obj = ConfiguracionTienda.load()
        self.check_object_permissions(self.request, obj)
        return obj

    def get(self, request, *args, **kwargs):
        return self.retrieve(request, *args, **kwargs)

    def patch(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)


class BannerStaffViewSet(viewsets.ModelViewSet):
    queryset = Banner.objects.all()
    serializer_class = BannerStaffSerializer
    permission_classes = [ModelPermissions]
    pagination_class = None


class LegalPagePublicView(APIView):
    """GET /api/tienda/legal/<slug>/ : aviso de privacidad o términos (sin login)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, slug):
        LegalPage.ensure_defaults()
        page = get_object_or_404(LegalPage, slug=slug)
        return Response(LegalPagePublicSerializer(page).data)


class LegalPageStaffViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """GET/PATCH /api/tienda/admin/legal/[<slug>/] : edición de los textos legales."""

    queryset = LegalPage.objects.all()
    serializer_class = LegalPageStaffSerializer
    permission_classes = [ModelPermissions]
    lookup_field = "slug"
    pagination_class = None
    http_method_names = ["get", "patch", "head", "options"]

    def list(self, request, *args, **kwargs):
        LegalPage.ensure_defaults()
        return super().list(request, *args, **kwargs)
