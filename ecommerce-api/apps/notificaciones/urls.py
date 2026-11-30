from rest_framework.routers import SimpleRouter

from . import views

app_name = "notificaciones"

router = SimpleRouter()
router.register("admin/campaigns", views.StaffCampaignViewSet, basename="staff-campaign")
router.register("", views.MyNotificationViewSet, basename="notification")

urlpatterns = router.urls
