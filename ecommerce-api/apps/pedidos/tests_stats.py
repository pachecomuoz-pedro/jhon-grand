from datetime import timedelta
from decimal import Decimal

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalogo.tests import make_product, make_variant
from apps.users.roles import Role
from apps.users.services import create_staff_member, register_customer

from .models import Order

URL = "/api/pedidos/admin/stats/"


def make_order(customer, total, status="pending", payment_status="pending", days_ago=0):
    order = Order.objects.create(
        customer=customer, status=status, payment_status=payment_status, fulfillment="pickup",
        payment_method="cash", customer_name="Cliente", customer_email=customer.email,
        subtotal=Decimal(total), total=Decimal(total),
    )
    if days_ago:
        Order.objects.filter(pk=order.pk).update(created_at=timezone.now() - timedelta(days=days_ago))
    return order


class StatsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("create_roles", verbosity=0)
        cls.admin = create_staff_member(email="admin@example.com", password="x", role=Role.ADMIN)
        cls.orders = create_staff_member(email="pedidos@example.com", password="x", role=Role.ORDER_MANAGER)
        cls.catalog = create_staff_member(email="cat@example.com", password="x", role=Role.CATALOG_MANAGER)
        cls.customer = register_customer(email="cli@example.com", password="x")

    def get(self, user=None, **params):
        client = APIClient()
        if user:
            client.force_authenticate(user)
        return client.get(URL, params)

    def test_permissions(self):
        self.assertEqual(self.get().status_code, 401)
        self.assertEqual(self.get(self.customer).status_code, 403)
        self.assertEqual(self.get(self.catalog).status_code, 403)
        self.assertEqual(self.get(self.orders).status_code, 200)
        self.assertEqual(self.get(self.admin).status_code, 200)

    def test_days_validation(self):
        self.assertEqual(self.get(self.admin, days="15").status_code, 400)
        self.assertEqual(self.get(self.admin, days="abc").status_code, 400)

    def test_totals_exclude_cancelled_and_compare_with_previous_period(self):
        make_order(self.customer, "100.00", payment_status="paid")
        make_order(self.customer, "50.50")
        make_order(self.customer, "999.00", status="cancelled")      # no cuenta
        make_order(self.customer, "200.00", days_ago=3, payment_status="paid")
        make_order(self.customer, "80.00", days_ago=10)               # periodo anterior (7 días)
        make_order(self.customer, "500.00", days_ago=40)              # fuera de ambos

        data = self.get(self.admin, days="7").data
        self.assertEqual(data["period"]["orders"], 3)
        self.assertEqual(data["period"]["sales"], "350.50")
        self.assertEqual(data["period"]["average_ticket"], "116.83")
        self.assertEqual(data["period"]["collected"], "300.00")
        self.assertEqual(data["period"]["to_collect"], "50.50")
        self.assertEqual(data["today"], {"orders": 2, "sales": "150.50"})
        self.assertEqual(data["previous"], {"orders": 1, "sales": "80.00"})
        self.assertEqual(len(data["daily"]), 7)
        self.assertEqual(sum(Decimal(d["sales"]) for d in data["daily"]), Decimal("350.50"))
        self.assertEqual(data["by_status"]["cancelled"], 1)
        self.assertEqual(data["by_fulfillment"], {"pickup": 3})

    def test_empty_store(self):
        data = self.get(self.admin).data
        self.assertEqual(data["period"]["sales"], "0.00")
        self.assertEqual(data["period"]["average_ticket"], "0.00")
        self.assertEqual(len(data["daily"]), 30)
        self.assertEqual(data["top_products"], [])

    def test_low_stock_visible_only_with_catalog_permission(self):
        make_variant(make_product("Playera"), stock=0)
        make_variant(make_product("Gorra"), stock=3)
        make_variant(make_product("Mochila"), stock=50)
        low = self.get(self.admin).data["low_stock"]
        self.assertEqual(low["out_of_stock"], 1)
        self.assertEqual([i["stock"] for i in low["items"]], [0, 3])
