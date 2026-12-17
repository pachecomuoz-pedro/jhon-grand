from datetime import timedelta
from decimal import Decimal

from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from apps.pedidos import services
from apps.pedidos.models import CartItem, Order
from apps.pedidos.tests import F, M, OrdersBase, S
from apps.users.roles import Role
from apps.users.services import create_staff_member, register_customer

URL = "/api/auth/admin/customers/"


class CustomersAdminTests(OrdersBase):
    def setUp(self):
        super().setUp()
        call_command("create_roles", verbosity=0)
        self.admin = create_staff_member(email="a@example.com", password="x", role=Role.ADMIN)
        self.orders_mgr = create_staff_member(email="o@example.com", password="x", role=Role.ORDER_MANAGER)
        self.catalog = create_staff_member(email="c@example.com", password="x", role=Role.CATALOG_MANAGER)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def buy(self, user, qty=2, variant=None):
        services.add_to_cart(user, variant or self.milk, qty)
        return services.create_order(user, fulfillment=F.PICKUP, payment_method=M.CASH)

    def other(self, email="otro@example.com", **kw):
        return register_customer(email=email, password="x", first_name=kw.pop("first_name", "Luis"), last_name="Gómez", phone="5500000000", **kw)

    def test_permissions_by_role(self):
        for user, code in ((self.admin, 200), (self.orders_mgr, 200), (self.catalog, 403), (self.customer, 403)):
            api = APIClient()
            api.force_authenticate(user)
            self.assertEqual(api.get(URL).status_code, code, user.email)
        self.assertEqual(APIClient().get(URL).status_code, 401)

    def test_list_with_totals_and_cancelled_orders_ignored(self):
        self.buy(self.customer, 2)  # 50.00
        cancelled = self.buy(self.customer, 4)
        services.change_status(cancelled, S.CANCELLED, by=self.customer)
        self.other()
        data = self.api.get(URL).json()
        by_email = {r["email"]: r for r in data["results"]}
        self.assertEqual(by_email["cliente@example.com"]["orders_count"], 1)
        self.assertEqual(by_email["cliente@example.com"]["total_spent"], "50.00")
        self.assertEqual(by_email["otro@example.com"]["segment"], "none")
        self.assertEqual(data["summary"]["total"], 2)
        self.assertEqual(data["summary"]["none"], 1)

    def test_search_filters_and_orders(self):
        self.buy(self.customer, 2)
        self.other()
        self.assertEqual(self.api.get(URL, {"search": "gómez"}).json()["count"], 1)
        self.assertEqual(self.api.get(URL, {"search": "5512345678"}).json()["count"], 1)
        rows = self.api.get(URL, {"ordering": "-total_spent"}).json()["results"]
        self.assertEqual(rows[0]["email"], "cliente@example.com")
        self.assertEqual(self.api.get(URL, {"segment": "new"}).json()["count"], 1)
        self.assertEqual(self.api.get(URL, {"segment": "none"}).json()["count"], 1)

    def test_segments_recurrent_inactive_and_vip(self):
        self.buy(self.customer, 1)
        self.buy(self.customer, 1)
        old = self.other("viejo@example.com")
        o = self.buy(old, 1)
        Order.objects.filter(pk=o.pk).update(created_at=timezone.now() - timedelta(days=120))
        vip = self.other("vip@example.com")
        for _ in range(3):
            self.buy(vip, 1)
        seg = {r["email"]: r["segment"] for r in self.api.get(URL).json()["results"]}
        self.assertEqual(seg["viejo@example.com"], "inactive")
        self.assertEqual(seg["vip@example.com"], "vip")
        self.assertEqual(seg["cliente@example.com"], "recurrent")

    def test_abandoned_cart_segment(self):
        services.add_to_cart(self.customer, self.milk, 1)
        self.assertEqual(self.api.get(URL, {"segment": "abandoned"}).json()["count"], 0)  # recién movido
        CartItem.objects.update(updated_at=timezone.now() - timedelta(hours=48))
        data = self.api.get(URL, {"segment": "abandoned"}).json()
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["summary"]["abandoned"], 1)

    def test_detail_has_stats_addresses_and_orders(self):
        self.buy(self.customer, 2)
        self.buy(self.customer, 4, self.bread)
        res = self.api.get(f"{URL}{self.customer.customer_profile.id}/").json()
        st = res["stats"]
        self.assertEqual(st["orders_count"], 2)
        self.assertEqual(Decimal(st["total_spent"]), Decimal("92.00"))
        self.assertEqual(st["average_ticket"], "46.00")
        self.assertIn("Efectivo", st["favorite_payment"])
        self.assertEqual(st["top_products"][0]["name"], "Pan")
        self.assertEqual(len(res["orders"]), 2)
        self.assertEqual(len(res["addresses"]), 1)
        self.assertEqual(res["email"], "cliente@example.com")
        self.assertEqual(self.api.get(f"{URL}99999/").status_code, 404)


class CustomerCreateByAdminTests(OrdersBase):
    def setUp(self):
        super().setUp()
        call_command("create_roles", verbosity=0)
        self.admin = create_staff_member(email="a@example.com", password="x", role=Role.ADMIN)
        self.orders_mgr = create_staff_member(email="o@example.com", password="x", role=Role.ORDER_MANAGER)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)
        self.data = {"email": " Compa@Example.com ", "first_name": "Ana", "last_name": "Ruiz", "phone": "5511112222", "password": "Contra-Segura-482"}

    def test_admin_creates_customer_who_can_log_in(self):
        r = self.api.post(URL, self.data, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertNotIn("password", r.json())
        from apps.users.models import CustomerProfile, User

        user = User.objects.get(email="compa@example.com")
        self.assertTrue(CustomerProfile.objects.filter(user=user).exists())
        self.assertTrue(user.groups.filter(name=Role.CUSTOMER).exists())
        self.assertFalse(user.customer_profile.accepts_marketing)
        self.assertEqual((user.first_name, user.phone), ("Ana", "5511112222"))
        login = APIClient().post("/api/auth/login/", {"email": "compa@example.com", "password": "Contra-Segura-482"}, format="json")
        self.assertEqual(login.status_code, 200, login.content)
        listed = self.api.get(URL, {"search": "compa"}).json()
        self.assertEqual(listed["count"], 1)

    def test_duplicate_email_and_weak_password_rejected(self):
        self.assertEqual(self.api.post(URL, self.data, format="json").status_code, 201)
        dup = self.api.post(URL, {**self.data, "email": "COMPA@example.com"}, format="json")
        self.assertEqual(dup.status_code, 400)
        self.assertIn("email", dup.json())
        weak = self.api.post(URL, {**self.data, "email": "otra@example.com", "password": "123"}, format="json")
        self.assertEqual(weak.status_code, 400)
        self.assertIn("password", weak.json())

    def test_only_admin_can_create(self):
        api = APIClient()
        api.force_authenticate(self.orders_mgr)
        self.assertEqual(api.post(URL, self.data, format="json").status_code, 403)
        self.assertEqual(APIClient().post(URL, self.data, format="json").status_code, 401)
