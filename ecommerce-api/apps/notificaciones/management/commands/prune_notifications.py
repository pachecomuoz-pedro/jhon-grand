from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.notificaciones.models import Notification


class Command(BaseCommand):
    help = "Borra avisos viejos: los leídos tras --read-days (90) y los no leídos tras --unread-days (365). Programar con cron."

    def add_arguments(self, parser):
        parser.add_argument("--read-days", type=int, default=90)
        parser.add_argument("--unread-days", type=int, default=365)

    def handle(self, *args, **opts):
        now = timezone.now()
        read, _ = Notification.objects.filter(
            read_at__isnull=False, created_at__lt=now - timedelta(days=opts["read_days"])
        ).delete()
        unread, _ = Notification.objects.filter(
            read_at__isnull=True, created_at__lt=now - timedelta(days=opts["unread_days"])
        ).delete()
        self.stdout.write(f"Avisos borrados: {read + unread}")
