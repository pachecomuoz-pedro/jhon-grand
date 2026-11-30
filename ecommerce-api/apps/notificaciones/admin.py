from django.contrib import admin

from .models import Campaign, Notification


@admin.register(Campaign)
class CampaignAdmin(admin.ModelAdmin):
    list_display = ("title", "audience", "promotional", "recipients_count", "created_by", "created_at")
    list_filter = ("audience", "promotional")
    readonly_fields = ("recipients_count", "created_by")


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("title", "user", "kind", "read_at", "created_at")
    list_filter = ("kind",)
    search_fields = ("title", "user__email")
    raw_id_fields = ("user", "campaign")
