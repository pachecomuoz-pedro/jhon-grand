from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import BannerStaffViewSet, ConfiguracionPublicaView, ConfiguracionStaffView, LegalPagePublicView, LegalPageStaffViewSet

router = DefaultRouter()
router.register("admin/banners", BannerStaffViewSet, basename="staff-banner")
router.register("admin/legal", LegalPageStaffViewSet, basename="staff-legal")

app_name = "tienda"

urlpatterns = [
    path("config/", ConfiguracionPublicaView.as_view(), name="config"),
    path("legal/<slug:slug>/", LegalPagePublicView.as_view(), name="legal"),
    path("admin/config/", ConfiguracionStaffView.as_view(), name="staff-config"),
    path("", include(router.urls)),
]
