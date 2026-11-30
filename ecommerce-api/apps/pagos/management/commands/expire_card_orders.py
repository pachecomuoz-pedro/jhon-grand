from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.pagos.models import Payment
from apps.pedidos import services
from apps.pedidos.models import Order


class Command(BaseCommand):
    help = "Cancela los pedidos con tarjeta que no se pagaron a tiempo (libera su inventario). Programar con cron."

    def add_arguments(self, parser):
        parser.add_argument("--minutes", type=int, default=60)

    def handle(self, *args, **opts):
        limit = timezone.now() - timedelta(minutes=opts["minutes"])
        orders = Order.objects.filter(
            payment_method=Order.PaymentMethod.CARD, status=Order.Status.PENDING,
            payment_status=Order.PaymentStatus.PENDING, created_at__lt=limit,
        )
        done = 0
        for order in orders:
            if order.payments.filter(status=Payment.Status.PROCESSING).exists():
                continue  # Stripe aún está resolviendo ese pago
            services.change_status(order, Order.Status.CANCELLED, note="Venció el tiempo para pagar con tarjeta")
            done += 1
        self.stdout.write(f"Pedidos cancelados: {done}")
