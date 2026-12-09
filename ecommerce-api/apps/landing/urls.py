from django.urls import path

from .views import LandingAdminView, LandingAssetView, LandingOrderView, LandingPublicView, LandingSectionView

app_name = "landing"

urlpatterns = [
    path("", LandingPublicView.as_view(), name="public"),
    path("admin/", LandingAdminView.as_view(), name="admin"),
    path("admin/sections/<str:key>/", LandingSectionView.as_view(), name="section"),
    path("admin/order/", LandingOrderView.as_view(), name="order"),
    path("admin/assets/", LandingAssetView.as_view(), name="assets"),
]
