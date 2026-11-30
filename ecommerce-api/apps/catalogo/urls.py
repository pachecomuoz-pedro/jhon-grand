from django.urls import path
from rest_framework.routers import SimpleRouter

from . import inventory, views

app_name = "catalogo"

router = SimpleRouter()
# Público
router.register("categories", views.CategoryPublicViewSet, basename="category")
router.register("products", views.ProductPublicViewSet, basename="product")
# Personal
router.register("admin/categories", views.CategoryStaffViewSet, basename="staff-category")
router.register("admin/products", views.ProductStaffViewSet, basename="staff-product")
router.register("admin/variants", views.VariantStaffViewSet, basename="staff-variant")
router.register("admin/images", views.ImageStaffViewSet, basename="staff-image")
router.register("admin/stock-movements", views.StockMovementStaffViewSet, basename="staff-stock")

urlpatterns = [path("admin/inventory/", inventory.InventoryView.as_view(), name="staff-inventory")] + router.urls
