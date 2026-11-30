from django.contrib import admin

from .models import Promotion


@admin.register(Promotion)
class PromotionAdmin(admin.ModelAdmin):
    list_display = ("name", "kind", "code", "is_active", "starts_at", "ends_at")
    list_filter = ("kind", "is_active")
    search_fields = ("name", "code")
