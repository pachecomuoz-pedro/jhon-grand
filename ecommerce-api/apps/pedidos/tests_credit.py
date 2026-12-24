from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from apps.users.models import credit_options
from apps.users.roles import Role
from apps.users.services import create_staff_member

from .models import Order
from .services import OrderError
from . import services
from .tests import F, M, OrdersBase, call_command

ADMIN_CUSTOMERS = "/api/auth/admin/customers/"


class CreditTests(OrdersBase):
    def setUp(self):
        super().setUp()
        call_command("create_roles", verbosity=0)
        self.admin = create_staff_member(email="admin@example.com", password="x", role=Role.ADMIN)
        self.manager = create_staff_member(email="pedidos@example.com", password="x", role=Role.ORDER_MANAGER)

    def grant(self, days):
        profile = self.customer.customer_profile
        profile.credit_days = days
        profile.save()

    def api(self, user):
        c = APIClient()
        c.force_authenticate(user)
        return c

    def test_option_is_exactly_the_granted_term(self):
        self.assertEqual(credit_options(0), [])
        self.assertEqual(credit_options(15), [15])
        self.assertEqual(credit_options(30), [30])
        self.assertEqual(credit_options(60), [60])
        self.assertEqual(credit_options(45), [])

    def test_no_credit_cannot_use_it(self):
        services.add_to_cart(self.customer, self.milk, 1)
        with self.assertRaises(OrderError):
            services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CREDIT, credit_days=15)

    def test_term_must_be_within_grant(self):
        self.grant(15)
        services.add_to_cart(self.customer, self.milk, 1)
        with self.assertRaises(OrderError):
            services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CREDIT, credit_days=30)

    def test_single_option_is_implied_and_due_date_set(self):
        self.grant(15)
        services.add_to_cart(self.customer, self.milk, 1)
        order = services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CREDIT)
        self.assertEqual(order.credit_days, 15)
        self.assertEqual(order.credit_due_date, timezone.localdate() + timedelta(days=15))
        self.assertEqual(order.payment_status, Order.PaymentStatus.PENDING)

    def test_only_the_exact_term_is_allowed(self):
        self.grant(60)
        services.add_to_cart(self.customer, self.milk, 1)
        with self.assertRaises(OrderError):
            services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CREDIT, credit_days=30)
        order = services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CREDIT)
        self.assertEqual(order.credit_days, 60)

    def test_delivery_does_not_mark_credit_paid(self):
        self.grant(15)
        services.add_to_cart(self.customer, self.milk, 1)
        order = services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CREDIT)
        for st in ("confirmed", "preparing", "ready", "delivered"):
            order = services.change_status(order, st, by=self.admin)
        self.assertEqual(order.payment_status, Order.PaymentStatus.PENDING)

    def test_me_exposes_options_and_checkout_api(self):
        self.grant(30)
        c = self.api(self.customer)
        self.assertEqual(c.get("/api/auth/me/").json()["credit_options"], [30])
        services.add_to_cart(self.customer, self.milk, 1)
        r = c.post("/api/pedidos/checkout/", {"fulfillment": "pickup", "payment_method": "credit", "credit_days": 30}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["credit_days"], 30)

    def test_admin_sets_credit_days(self):
        pid = self.customer.customer_profile.pk
        url = f"{ADMIN_CUSTOMERS}{pid}/"
        r = self.api(self.admin).patch(url, {"credit_days": 60}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["credit_days"], 60)
        self.assertEqual(self.api(self.admin).patch(url, {"credit_days": 45}, format="json").status_code, 400)
        self.assertEqual(self.api(self.manager).patch(url, {"credit_days": 15}, format="json").status_code, 403)

    def test_credit_list_and_move_to_payments(self):
        self.grant(15)
        services.add_to_cart(self.customer, self.milk, 2)
        order = services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CREDIT)
        cash = self.place()  # efectivo: no debe salir en créditos
        c = self.api(self.manager)

        data = c.get("/api/pedidos/admin/credits/").json()
        self.assertEqual([r["number"] for r in data["results"]], [order.number])
        self.assertEqual(data["summary"]["count"], 1)
        self.assertEqual(data["results"][0]["days_left"], 15)
        ledger = c.get("/api/pagos/admin/registro/").json()
        self.assertNotIn(order.number, [r["order_number"] for r in ledger["results"]])
        self.assertIn(cash.number, [r["order_number"] for r in ledger["results"]])

        r = c.post(f"/api/pedidos/admin/orders/{order.number}/mark-paid/", {"settled_via": "transfer"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(c.get("/api/pedidos/admin/credits/").json()["results"], [])
        rows = {r["order_number"]: r for r in c.get("/api/pagos/admin/registro/").json()["results"]}
        row = rows[order.number]
        self.assertEqual((row["method"], row["method_display"], row["status"]), ("credit", "Crédito", "succeeded"))
        self.assertIn("15 días", row["detail"])
        self.assertIn("transferencia", row["detail"])
        only = c.get("/api/pagos/admin/registro/?method=credit").json()
        self.assertEqual([r["order_number"] for r in only["results"]], [order.number])

    def test_overdue_and_cancelled(self):
        self.grant(15)
        services.add_to_cart(self.customer, self.milk, 1)
        late = services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CREDIT)
        Order.objects.filter(pk=late.pk).update(credit_due_date=timezone.localdate() - timedelta(days=3))
        services.add_to_cart(self.customer, self.bread, 1)
        gone = services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CREDIT)
        services.change_status(gone, "cancelled", by=self.admin)
        data = self.api(self.manager).get("/api/pedidos/admin/credits/").json()
        self.assertEqual([r["number"] for r in data["results"]], [late.number])
        self.assertTrue(data["results"][0]["overdue"])
        self.assertEqual(data["summary"]["overdue_count"], 1)
        self.assertEqual(len(self.api(self.manager).get("/api/pedidos/admin/credits/?overdue=1").json()["results"]), 1)
        self.assertEqual(self.api(self.customer).get("/api/pedidos/admin/credits/").status_code, 403)
