from django.core.management.base import BaseCommand

from apps.pedidos.abandoned import send_abandoned_reminders


class Command(BaseCommand):
    help = "Envía el recordatorio de carrito abandonado (si el módulo está activo). Programar con cron cada 30-60 min."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Solo cuenta, no envía.")

    def handle(self, *args, **opts):
        n = send_abandoned_reminders(dry_run=opts["dry_run"])
        self.stdout.write(f"Recordatorios {'por enviar' if opts['dry_run'] else 'enviados'}: {n}")
