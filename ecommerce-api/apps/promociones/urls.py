from rest_framework.routers import SimpleRouter

from . import views

app_name = "promociones"

router = SimpleRouter()
router.register("admin/promotions", views.PromotionStaffViewSet, basename="staff-promotion")

urlpatterns = router.urls
