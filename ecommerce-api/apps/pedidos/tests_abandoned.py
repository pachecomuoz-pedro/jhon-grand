from datetime import timedelta

from django.core import mail
from django.core.management import call_command
from django.utils import timezone

from apps.pedidos import services
from apps.pedidos.abandoned import send_abandoned_reminders
from apps.pedidos.models import Cart, CartItem
from apps.pedidos.tests import OrdersBase


class AbandonedCartTests(OrdersBase):
    def setUp(self):
        super().setUp()
        self.config.enable_abandoned_cart = True
        self.config.abandoned_cart_hours = 24
        self.config.save()
        self.set_marketing(True)
        services.add_to_cart(self.customer, self.milk, 2)
        self.age(30)

    def set_marketing(self, value):
        self.customer.customer_profile.accepts_marketing = value
        self.customer.customer_profile.save()

    def age(self, hours):
        CartItem.objects.update(updated_at=timezone.now() - timedelta(hours=hours))

    def test_sends_once_for_an_abandoned_cart(self):
        self.assertEqual(send_abandoned_reminders(), 1)
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        self.assertIn("Leche", body)
        self.assertIn("/carrito", body)
        self.assertEqual(send_abandoned_reminders(), 0)  # no se repite
        self.assertEqual(len(mail.outbox), 1)

    def test_rearms_when_customer_changes_the_cart_and_abandons_again(self):
        send_abandoned_reminders()
        Cart.objects.update(abandoned_notified_at=timezone.now() - timedelta(hours=40))  # el aviso fue hace días
        services.add_to_cart(self.customer, self.bread, 1)
        self.age(30)
        self.assertEqual(send_abandoned_reminders(), 1)

    def test_not_before_waiting_time(self):
        self.age(2)
        self.assertEqual(send_abandoned_reminders(), 0)

    def test_module_off_or_no_marketing_consent_sends_nothing(self):
        self.set_marketing(False)
        self.assertEqual(send_abandoned_reminders(), 0)
        self.set_marketing(True)
        self.config.enable_abandoned_cart = False
        self.config.save()
        self.assertEqual(send_abandoned_reminders(), 0)
        self.assertEqual(len(mail.outbox), 0)

    def test_very_old_carts_are_ignored(self):
        self.age(24 * 20)
        self.assertEqual(send_abandoned_reminders(), 0)

    def test_skips_cart_without_available_products(self):
        from apps.catalogo.models import StockMovement

        StockMovement.objects.create(variant=self.milk, quantity=-10, reason="adjustment", note="x")
        self.assertEqual(send_abandoned_reminders(), 0)

    def test_placing_an_order_empties_cart_so_nothing_is_sent(self):
        services.create_order(self.customer, fulfillment="pickup", payment_method="cash")
        self.assertEqual(send_abandoned_reminders(), 0)

    def test_dry_run_and_command(self):
        self.assertEqual(send_abandoned_reminders(dry_run=True), 1)
        self.assertEqual(len(mail.outbox), 0)
        call_command("send_abandoned_carts")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIsNotNone(Cart.objects.get(user=self.customer).abandoned_notified_at)
