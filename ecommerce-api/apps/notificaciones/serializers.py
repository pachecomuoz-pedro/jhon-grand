import re

from rest_framework import serializers

from apps.users.models import User

from .models import Campaign, Notification

MAX_CHOSEN_USERS = 500


def validate_link(value):
    """Solo rutas de la tienda («/ofertas») o enlaces https. Nunca «javascript:» ni «//otro-sitio»."""
    value = (value or "").strip()
    if not value:
        return ""
    if value.startswith("/") and not value.startswith("//") and not re.search(r"[\s\\]", value):
        return value
    if re.match(r"^https?://[^\s]+$", value, re.IGNORECASE):
        return value
    raise serializers.ValidationError("Escribe una ruta de la tienda (por ejemplo /productos) o un enlace que empiece con https://.")


class NotificationSerializer(serializers.ModelSerializer):
    read = serializers.BooleanField(source="is_read", read_only=True)

    class Meta:
        model = Notification
        fields = ("id", "kind", "title", "body", "link", "read", "created_at")
        read_only_fields = fields


class CampaignSerializer(serializers.ModelSerializer):
    audience_label = serializers.CharField(source="get_audience_display", read_only=True)
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Campaign
        fields = (
            "id", "title", "body", "link", "audience", "audience_label", "promotional",
            "recipients_count", "created_by_name", "created_at",
        )
        read_only_fields = fields

    def get_created_by_name(self, obj):
        return obj.created_by.get_full_name() if obj.created_by else ""


class CampaignCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=120)
    body = serializers.CharField(max_length=500)
    link = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    audience = serializers.ChoiceField(choices=Campaign.Audience.choices)
    promotional = serializers.BooleanField(default=True)
    user_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), required=False, allow_empty=True,
        max_length=MAX_CHOSEN_USERS, default=list,
    )

    def validate_title(self, value):
        return value.strip()

    def validate_body(self, value):
        return value.strip()

    def validate_link(self, value):
        return validate_link(value)

    def validate(self, attrs):
        if not attrs["title"] or not attrs["body"]:
            raise serializers.ValidationError("Escribe el título y el mensaje.")
        if attrs["audience"] == Campaign.Audience.USERS and not attrs["user_ids"]:
            raise serializers.ValidationError({"user_ids": "Elige al menos un cliente."})
        return attrs


class CustomerLookupSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="get_full_name", read_only=True)

    class Meta:
        model = User
        fields = ("id", "name", "email")
        read_only_fields = fields
