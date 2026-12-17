from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("admin/payments", views.StaffPaymentViewSet, basename="admin-payments")

urlpatterns = [
    path("cards/", views.CardListView.as_view()),
    path("cards/setup-intent/", views.SetupIntentView.as_view()),
    path("cards/<int:pk>/", views.CardDetailView.as_view()),
    path("cards/<int:pk>/default/", views.CardDefaultView.as_view()),
    path("orders/<str:number>/pay/", views.PayOrderView.as_view()),
    path("orders/<str:number>/confirm/", views.ConfirmPaymentView.as_view()),
    path("payments/", views.MyPaymentListView.as_view()),
    path("webhook/", views.webhook),
    path("admin/registro/", views.PaymentLedgerView.as_view()),
    *router.urls,
]
