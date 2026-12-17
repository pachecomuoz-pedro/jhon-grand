from django.urls import path
from rest_framework.routers import SimpleRouter

from . import stats, views

app_name = "pedidos"

router = SimpleRouter()
router.register("orders", views.MyOrderViewSet, basename="order")
router.register("admin/orders", views.StaffOrderViewSet, basename="staff-order")

urlpatterns = [
    path("cart/", views.CartView.as_view(), name="cart"),
    path("cart/items/", views.CartItemsView.as_view(), name="cart-items"),
    path("cart/items/<int:pk>/", views.CartItemDetailView.as_view(), name="cart-item"),
    path("cart/coupon/", views.CartCouponView.as_view(), name="cart-coupon"),
    path("cart/merge/", views.CartMergeView.as_view(), name="cart-merge"),
    path("checkout/", views.CheckoutView.as_view(), name="checkout"),
    path("admin/credits/", views.CreditListView.as_view(), name="staff-credits"),
    path("admin/stats/", stats.StatsView.as_view(), name="staff-stats"),
] + router.urls
