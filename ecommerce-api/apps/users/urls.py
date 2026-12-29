from django.urls import path
from rest_framework.routers import SimpleRouter
from rest_framework_simplejwt.views import TokenRefreshView

from . import application_views, customers, team, views

app_name = "users"

router = SimpleRouter()
router.register("addresses", views.AddressViewSet, basename="address")
router.register("admin/team", team.TeamViewSet, basename="team")

urlpatterns = [
    path("login/", views.LoginView.as_view(), name="login"),
    path("maps/resolve/", views.MapsResolveView.as_view(), name="maps-resolve"),
    path("refresh/", TokenRefreshView.as_view(), name="refresh"),
    path("logout/", views.LogoutView.as_view(), name="logout"),
    path("register/", views.RegisterView.as_view(), name="register"),
    path("google/", views.GoogleLoginView.as_view(), name="google"),
    path("admin/customers/", customers.CustomerListView.as_view(), name="staff-customers"),
    path("admin/customers/<int:pk>/", customers.CustomerDetailView.as_view(), name="staff-customer"),
    path("me/", views.MeView.as_view(), name="me"),
    path("me/application/", application_views.MyApplicationView.as_view(), name="my-application"),
    path("verify-email/", application_views.VerifyEmailView.as_view(), name="verify-email"),
    path("verify-email/resend/", application_views.ResendVerificationView.as_view(), name="verify-email-resend"),
    path("admin/applications/", application_views.ApplicationListView.as_view(), name="staff-applications"),
    path("admin/applications/<int:pk>/", application_views.ApplicationDetailView.as_view(), name="staff-application"),
    path("admin/applications/<int:pk>/approve/", application_views.ApplicationApproveView.as_view(), name="staff-application-approve"),
    path("admin/applications/<int:pk>/reject/", application_views.ApplicationRejectView.as_view(), name="staff-application-reject"),
    path("admin/applications/<int:pk>/documents/<int:doc_id>/", application_views.ApplicationDocumentView.as_view(), name="staff-application-document"),
    path("password/change/", views.PasswordChangeView.as_view(), name="password-change"),
    path("password-reset/", views.PasswordResetRequestView.as_view(), name="password-reset"),
    path("password-reset/confirm/", views.PasswordResetConfirmView.as_view(), name="password-reset-confirm"),
]

urlpatterns += router.urls
