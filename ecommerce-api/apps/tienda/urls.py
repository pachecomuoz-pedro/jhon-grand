from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import BannerStaffViewSet, ConfiguracionPublicaView, ConfiguracionStaffView

router = DefaultRouter()
router.register("admin/banners", BannerStaffViewSet, basename="staff-banner")

app_name = "tienda"

urlpatterns = [
    path("config/", ConfiguracionPublicaView.as_view(), name="config"),
    path("admin/config/", ConfiguracionStaffView.as_view(), name="staff-config"),
    path("", include(router.urls)),
]
