import copy
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.pagos import services, stripe_client
from apps.pagos.models import Payment, PaymentCustomer, Refund, SavedCard, StripeEvent
from apps.pagos.services import PaymentError
from apps.pedidos import services as order_services
from apps.pedidos.models import Order
from apps.pedidos.tests import OrdersBase
from apps.users.roles import Role
from apps.users.services import create_staff_member, register_customer

M, S, PS = Order.PaymentMethod, Order.Status, Order.PaymentStatus
CARD_SETTINGS = dict(STRIPE_SECRET_KEY="sk_test_x", STRIPE_PUBLISHABLE_KEY="pk_test_x", STRIPE_WEBHOOK_SECRET="whsec_x")


class FakeGateway:
    """Sustituye a stripe_client: Stripe en memoria, sin red."""

    StripeUnavailable = stripe_client.StripeUnavailable

    def __init__(self):
        self.intents, self.methods, self.refunds = {}, {}, []
        self.customers, self.detached, self.cancelled = 0, [], []

    # -- clientes y métodos de pago
    def create_customer(self, **kw):
        self.customers += 1
        return {"id": f"cus_{self.customers}"}

    def create_setup_intent(self, *, customer_id):
        return {"id": "seti_1", "client_secret": "seti_1_secret"}

    def add_method(self, customer_id, pm_id="pm_1", last4="4242", fingerprint="fp1"):
        self.methods[pm_id] = {
            "id": pm_id, "type": "card", "customer": customer_id,
            "card": {"brand": "visa", "last4": last4, "exp_month": 12, "exp_year": 2099, "funding": "credit", "fingerprint": fingerprint},
        }
        return pm_id

    def retrieve_payment_method(self, pm_id):
        return copy.deepcopy(self.methods[pm_id])

    def detach_payment_method(self, pm_id):
        self.detached.append(pm_id)

    # -- cobros
    def create_payment_intent(self, **params):
        pi_id = f"pi_{len(self.intents) + 1}"
        intent = {
            "id": pi_id, "client_secret": f"{pi_id}_secret", "status": "requires_payment_method",
            "amount": params["amount"], "metadata": params.get("metadata", {}), "latest_charge": None,
            "payment_method": params.get("payment_method"), "last_payment_error": None,
        }
        self.intents[pi_id] = intent
        if params.get("confirm"):
            self.succeed(pi_id, params["payment_method"])
        return copy.deepcopy(intent)

    def succeed(self, pi_id, pm_id="pm_1"):
        intent = self.intents[pi_id]
        intent.update(status="succeeded", payment_method=pm_id, latest_charge={
            "id": f"ch_{pi_id}", "receipt_url": "https://stripe.test/r", "amount_refunded": 0,
            "payment_method_details": {"card": {"brand": "visa", "last4": "4242", "exp_month": 12, "exp_year": 2099}},
        })

    def fail(self, pi_id):
        self.intents[pi_id].update(
            status="requires_payment_method",
            last_payment_error={"code": "card_declined", "decline_code": "insufficient_funds", "message": "Fondos insuficientes"},
        )

    def retrieve_payment_intent(self, pi_id):
        return copy.deepcopy(self.intents[pi_id])

    def cancel_payment_intent(self, pi_id):
        if self.intents[pi_id]["status"] == "succeeded":
            raise PaymentError("Ya está pagado")
        self.intents[pi_id]["status"] = "canceled"
        self.cancelled.append(pi_id)

    def create_refund(self, *, payment_intent_id, amount_cents, reason, metadata, idempotency_key):
        self.refunds.append((payment_intent_id, amount_cents, idempotency_key))
        charge = self.intents[payment_intent_id]["latest_charge"]
        charge["amount_refunded"] += amount_cents
        return {"id": f"re_{len(self.refunds)}", "status": "succeeded"}


@override_settings(**CARD_SETTINGS)
class CardBase(OrdersBase):
    def setUp(self):
        super().setUp()
        self.fake = FakeGateway()
        patcher = mock.patch("apps.pagos.services.gateway", self.fake)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.api = APIClient()
        self.api.force_authenticate(self.customer)

    def card_order(self, user=None):
        return self.place(user=user, payment=M.CARD, fulfillment=Order.Fulfillment.PICKUP)

    def paid_order(self):
        order = self.card_order()
        payment, _ = services.start_payment(self.customer, order)
        self.fake.succeed(payment.stripe_payment_intent_id)
        payment = services.sync_payment(payment.stripe_payment_intent_id)
        order.refresh_from_db()
        return order, payment


class StartPaymentTests(CardBase):
    def test_start_creates_payment_and_secret(self):
        order = self.card_order()
        payment, secret = services.start_payment(self.customer, order)
        self.assertEqual(payment.status, Payment.Status.REQUIRES_PAYMENT_METHOD)
        self.assertEqual(payment.amount, order.total)
        self.assertTrue(secret)
        self.assertEqual(self.fake.intents[payment.stripe_payment_intent_id]["amount"], int(order.total * 100))
        self.assertTrue(PaymentCustomer.objects.filter(user=self.customer).exists())

    def test_rejects_other_users_cash_and_non_pending_orders(self):
        other = register_customer(email="otro@example.com", password="x")
        order = self.card_order()
        with self.assertRaises(PaymentError):
            services.start_payment(other, order)
        cash = self.place(payment=M.CASH)
        with self.assertRaises(PaymentError):
            services.start_payment(self.customer, cash)

    def test_retry_cancels_previous_intent(self):
        order = self.card_order()
        first, _ = services.start_payment(self.customer, order)
        second, _ = services.start_payment(self.customer, order)
        first.refresh_from_db()
        self.assertEqual(first.status, Payment.Status.CANCELED)
        self.assertNotEqual(first.pk, second.pk)

    @override_settings(STRIPE_SECRET_KEY="")
    def test_create_order_rejects_card_without_stripe(self):
        order_services.add_to_cart(self.customer, self.milk, 1)
        with self.assertRaises(order_services.OrderError):
            order_services.create_order(self.customer, fulfillment="pickup", payment_method=M.CARD)

    def test_saved_card_charges_immediately_and_must_be_owned(self):
        customer = services.ensure_customer(self.customer)
        self.fake.add_method(customer.stripe_customer_id)
        card = services.save_card_from_stripe(self.customer, "pm_1")
        payment, _ = services.start_payment(self.customer, self.card_order(), saved_card=card)
        self.assertEqual(payment.status, Payment.Status.SUCCEEDED)
        other = register_customer(email="otro@example.com", password="x")
        with self.assertRaises(PaymentError):
            services.start_payment(other, self.card_order(user=other), saved_card=card)


class SyncAndWebhookTests(CardBase):
    def test_success_marks_order_paid_and_saves_card_on_request(self):
        order = self.card_order()
        payment, _ = services.start_payment(self.customer, order, save_card=True)
        customer = PaymentCustomer.objects.get(user=self.customer)
        self.fake.add_method(customer.stripe_customer_id)
        self.fake.succeed(payment.stripe_payment_intent_id)
        payment = services.sync_payment(payment.stripe_payment_intent_id)
        order.refresh_from_db()
        self.assertEqual(payment.status, Payment.Status.SUCCEEDED)
        self.assertEqual(payment.card_last4, "4242")
        self.assertIsNotNone(payment.paid_at)
        self.assertEqual(order.payment_status, PS.PAID)
        card = SavedCard.objects.get(user=self.customer)
        self.assertTrue(card.is_default)
        self.assertEqual(payment.saved_card, card)

    def test_card_not_saved_without_opt_in(self):
        payment, _ = services.start_payment(self.customer, self.card_order())
        self.fake.succeed(payment.stripe_payment_intent_id)
        services.sync_payment(payment.stripe_payment_intent_id)
        self.assertFalse(SavedCard.objects.exists())

    def test_failure_is_recorded_and_order_stays_unpaid(self):
        order = self.card_order()
        payment, _ = services.start_payment(self.customer, order)
        self.fake.fail(payment.stripe_payment_intent_id)
        payment = services.sync_payment(payment.stripe_payment_intent_id)
        order.refresh_from_db()
        self.assertEqual(payment.status, Payment.Status.FAILED)
        self.assertEqual(payment.failure_code, "insufficient_funds")
        self.assertEqual(order.payment_status, PS.PENDING)

    def event(self, pi_id, event_id="evt_1", type_="payment_intent.succeeded"):
        return {"id": event_id, "type": type_, "data": {"object": {"id": pi_id, "metadata": {"order_number": "x"}}}}

    def post_webhook(self, event):
        with mock.patch.object(stripe_client, "construct_event", return_value=event):
            return APIClient().post("/api/pagos/webhook/", data=b"{}", content_type="application/json", HTTP_STRIPE_SIGNATURE="t")

    def test_webhook_marks_paid_and_is_idempotent(self):
        order = self.card_order()
        payment, _ = services.start_payment(self.customer, order)
        self.fake.succeed(payment.stripe_payment_intent_id)
        event = self.event(payment.stripe_payment_intent_id)
        self.assertEqual(self.post_webhook(event).status_code, 200)
        order.refresh_from_db()
        self.assertEqual(order.payment_status, PS.PAID)
        self.assertEqual(self.post_webhook(event).status_code, 200)
        self.assertEqual(StripeEvent.objects.filter(event_id="evt_1").count(), 1)
        self.assertTrue(StripeEvent.objects.get(event_id="evt_1").processed_at)

    def test_invalid_signature_returns_400(self):
        response = APIClient().post("/api/pagos/webhook/", data=b"{}", content_type="application/json", HTTP_STRIPE_SIGNATURE="malo")
        self.assertEqual(response.status_code, 400)

    def test_webhook_for_unknown_own_payment_asks_stripe_to_retry(self):
        response = self.post_webhook(self.event("pi_desconocido"))
        self.assertEqual(response.status_code, 500)
        self.assertTrue(StripeEvent.objects.get(event_id="evt_1").error)

    def test_confirm_endpoint_syncs_from_stripe(self):
        order = self.card_order()
        response = self.api.post(f"/api/pagos/orders/{order.number}/pay/", {}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data["client_secret"])
        pi = Payment.objects.get().stripe_payment_intent_id
        self.fake.succeed(pi)
        response = self.api.post(f"/api/pagos/orders/{order.number}/confirm/", {"payment_intent_id": pi}, format="json")
        self.assertEqual(response.data["status"], "succeeded")
        order.refresh_from_db()
        self.assertEqual(order.payment_status, PS.PAID)
        history = self.api.get("/api/pagos/payments/").data
        self.assertEqual(len(history), 1)

    def test_cannot_pay_or_confirm_someone_elses_order(self):
        order = self.card_order()
        other = APIClient()
        other.force_authenticate(register_customer(email="otro@example.com", password="x"))
        self.assertEqual(other.post(f"/api/pagos/orders/{order.number}/pay/", {}, format="json").status_code, 404)


class RefundTests(CardBase):
    def setUp(self):
        super().setUp()
        call_command("create_roles", verbosity=0)
        self.admin = create_staff_member(email="admin@example.com", password="x", role=Role.ADMIN)
        self.manager = create_staff_member(email="pedidos@example.com", password="x", role=Role.ORDER_MANAGER)

    def test_partial_then_full_refund(self):
        order, payment = self.paid_order()
        refund = services.refund_payment(payment, amount=Decimal("10.00"), by=self.admin)
        payment.refresh_from_db()
        self.assertEqual(payment.status, Payment.Status.PARTIALLY_REFUNDED)
        self.assertEqual(refund.amount, Decimal("10.00"))
        services.refund_payment(payment, by=self.admin)
        payment.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(payment.status, Payment.Status.REFUNDED)
        self.assertEqual(payment.refunded_amount, payment.amount)
        self.assertEqual(order.payment_status, PS.REFUNDED)
        with self.assertRaises(PaymentError):
            services.refund_payment(payment)

    def test_cannot_refund_more_than_paid(self):
        _, payment = self.paid_order()
        with self.assertRaises(PaymentError):
            services.refund_payment(payment, amount=payment.amount + 1)

    def test_only_admin_can_refund_through_api(self):
        _, payment = self.paid_order()
        client = APIClient()
        client.force_authenticate(self.manager)
        self.assertEqual(client.get("/api/pagos/admin/payments/").status_code, 200)
        self.assertEqual(client.post(f"/api/pagos/admin/payments/{payment.pk}/refund/", {}, format="json").status_code, 403)
        client.force_authenticate(self.admin)
        response = client.post(f"/api/pagos/admin/payments/{payment.pk}/refund/", {"amount": "5.00", "note": "Prueba"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["refunds"][0]["amount"], "5.00")

    def test_customers_cannot_use_staff_endpoints(self):
        self.assertEqual(self.api.get("/api/pagos/admin/payments/").status_code, 403)

    def test_cancelling_unpaid_order_cancels_intent(self):
        order = self.card_order()
        payment, _ = services.start_payment(self.customer, order)
        with self.captureOnCommitCallbacks(execute=True):
            order_services.change_status(order, S.CANCELLED, by=self.admin)
        payment.refresh_from_db()
        self.assertEqual(payment.status, Payment.Status.CANCELED)
        self.assertIn(payment.stripe_payment_intent_id, self.fake.cancelled)

    def test_cancelling_paid_order_refunds_it(self):
        order, payment = self.paid_order()
        with self.captureOnCommitCallbacks(execute=True):
            order_services.change_status(order, S.CANCELLED, by=self.admin)
        payment.refresh_from_db()
        self.assertEqual(payment.status, Payment.Status.REFUNDED)
        self.assertEqual(payment.refunds.get().reason, Refund.Reason.ORDER_CANCELLED)

    def test_payment_after_cancellation_is_refunded_automatically(self):
        order = self.card_order()
        payment, _ = services.start_payment(self.customer, order)
        self.fake.succeed(payment.stripe_payment_intent_id)  # el pago entra justo mientras se cancela
        order_services.change_status(order, S.CANCELLED, by=self.admin)
        services.sync_payment(payment.stripe_payment_intent_id)
        payment.refresh_from_db()
        self.assertEqual(payment.status, Payment.Status.REFUNDED)


class OrderRulesTests(CardBase):
    def test_unpaid_card_order_cannot_advance(self):
        order = self.card_order()
        with self.assertRaises(order_services.OrderError):
            order_services.change_status(order, S.CONFIRMED)
        with self.assertRaises(order_services.OrderError):
            order_services.mark_paid(order)

    def test_paid_card_order_can_advance(self):
        order, _ = self.paid_order()
        self.assertEqual(order_services.change_status(order, S.CONFIRMED).status, S.CONFIRMED)

    def test_expire_command(self):
        old = self.card_order()
        Order.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(hours=3))
        fresh = self.place(payment=M.CARD, items=[(self.bread, 1)])
        cash = self.place(payment=M.CASH, items=[(self.bread, 1)])
        Order.objects.filter(pk=cash.pk).update(created_at=timezone.now() - timedelta(hours=3))
        call_command("expire_card_orders", "--minutes", "60", stdout=StringIO())
        for obj in (old, fresh, cash):
            obj.refresh_from_db()
        self.assertEqual(old.status, S.CANCELLED)
        self.assertEqual(fresh.status, S.PENDING)
        self.assertEqual(cash.status, S.PENDING)
        self.assertEqual(self.stock(self.milk), 10)  # se liberó el inventario


class CardsApiTests(CardBase):
    def setUp(self):
        super().setUp()
        self.customer_id = services.ensure_customer(self.customer).stripe_customer_id

    def test_add_list_default_and_remove(self):
        self.fake.add_method(self.customer_id, "pm_1", fingerprint="a")
        self.fake.add_method(self.customer_id, "pm_2", last4="1111", fingerprint="b")
        first = self.api.post("/api/pagos/cards/", {"payment_method_id": "pm_1"}, format="json")
        second = self.api.post("/api/pagos/cards/", {"payment_method_id": "pm_2"}, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertTrue(first.data["is_default"])
        self.assertFalse(SavedCard.objects.get(pk=second.data["id"]).is_default)
        self.assertEqual(self.api.post(f"/api/pagos/cards/{second.data['id']}/default/").status_code, 200)
        self.assertEqual(SavedCard.objects.filter(user=self.customer, is_default=True).count(), 1)
        self.assertEqual(self.api.delete(f"/api/pagos/cards/{second.data['id']}/").status_code, 204)
        self.assertIn("pm_2", self.fake.detached)
        cards = self.api.get("/api/pagos/cards/").data
        self.assertEqual(len(cards), 1)
        self.assertTrue(cards[0]["is_default"])  # la otra pasó a ser la principal

    def test_cannot_register_a_card_from_another_customer(self):
        self.fake.add_method("cus_ajeno", "pm_x")
        response = self.api.post("/api/pagos/cards/", {"payment_method_id": "pm_x"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(SavedCard.objects.exists())

    def test_same_physical_card_is_not_duplicated(self):
        self.fake.add_method(self.customer_id, "pm_1", fingerprint="same")
        self.fake.add_method(self.customer_id, "pm_2", fingerprint="same")
        services.save_card_from_stripe(self.customer, "pm_1")
        services.save_card_from_stripe(self.customer, "pm_2")
        self.assertEqual(SavedCard.objects.count(), 1)
        self.assertIn("pm_2", self.fake.detached)

    def test_cards_are_private(self):
        self.fake.add_method(self.customer_id)
        card = services.save_card_from_stripe(self.customer, "pm_1")
        other = APIClient()
        other.force_authenticate(register_customer(email="otro@example.com", password="x"))
        self.assertEqual(other.get("/api/pagos/cards/").data, [])
        self.assertEqual(other.delete(f"/api/pagos/cards/{card.pk}/").status_code, 404)

    def test_setup_intent(self):
        response = self.api.post("/api/pagos/cards/setup-intent/")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["client_secret"], "seti_1_secret")

    def test_detached_event_deactivates_card(self):
        self.fake.add_method(self.customer_id)
        card = services.save_card_from_stripe(self.customer, "pm_1")
        services.handle_event({"id": "evt_d", "type": "payment_method.detached", "data": {"object": {"id": "pm_1"}}})
        card.refresh_from_db()
        self.assertFalse(card.is_active)


class PublicConfigTests(OrdersBase):
    def card_block(self):
        return APIClient().get("/api/tienda/config/").data["checkout"]["card"]

    @override_settings(**CARD_SETTINGS)
    def test_enabled_when_configured(self):
        block = self.card_block()
        self.assertTrue(block["enabled"])
        self.assertEqual(block["publishableKey"], "pk_test_x")

    @override_settings(STRIPE_SECRET_KEY="", STRIPE_PUBLISHABLE_KEY="")
    def test_disabled_otherwise(self):
        self.assertFalse(self.card_block()["enabled"])


class LedgerTests(CardBase):
    URL = "/api/pagos/admin/registro/"

    def setUp(self):
        super().setUp()
        call_command("create_roles", verbosity=0)
        self.admin = create_staff_member(email="admin@example.com", password="x", role=Role.ADMIN)
        self.staff = APIClient()
        self.staff.force_authenticate(self.admin)
        self.cash = self.place(payment=M.CASH, fulfillment=Order.Fulfillment.PICKUP)
        self.transfer = self.place(payment=M.TRANSFER, fulfillment=Order.Fulfillment.PICKUP)
        self.card, self.payment = self.paid_order()

    def rows(self, **params):
        r = self.staff.get(self.URL, params)
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()

    def test_lists_card_transfer_and_cash(self):
        data = self.rows()
        self.assertEqual(data["count"], 3)
        by = {r["order_number"]: r for r in data["results"]}
        self.assertEqual(by[self.cash.number]["method"], "cash")
        self.assertEqual(by[self.cash.number]["method_display"], "Efectivo")
        self.assertEqual(by[self.cash.number]["status"], "pending")
        self.assertIsNone(by[self.cash.number]["payment"])
        self.assertEqual(by[self.transfer.number]["method_display"], "Transferencia")
        card = by[self.card.number]
        self.assertEqual((card["method"], card["status"]), ("card", "succeeded"))
        self.assertEqual(card["payment"]["id"], self.payment.pk)
        self.assertEqual(card["detail"], "Visa •••• 4242")

    def test_paid_cash_order_shows_as_paid(self):
        Order.objects.filter(pk=self.cash.pk).update(payment_status=PS.PAID, paid_at=timezone.now())
        paid = [r for r in self.rows(status="succeeded")["results"]]
        self.assertEqual({r["order_number"] for r in paid}, {self.cash.number, self.card.number})
        pending = self.rows(status="pending")["results"]
        self.assertEqual({r["order_number"] for r in pending}, {self.transfer.number})

    def test_filter_by_method_and_search(self):
        self.assertEqual([r["method"] for r in self.rows(method="transfer")["results"]], ["transfer"])
        self.assertEqual(self.rows(method="card")["count"], 1)
        self.assertEqual(self.rows(search=self.cash.number)["count"], 1)
        self.assertEqual(self.rows(status="failed")["count"], 0)

    def test_cancelled_unpaid_order_is_marked(self):
        Order.objects.filter(pk=self.cash.pk).update(status=S.CANCELLED)
        row = next(r for r in self.rows()["results"] if r["order_number"] == self.cash.number)
        self.assertEqual((row["status"], row["status_display"]), ("canceled", "Pedido cancelado"))

    def test_pagination_merges_sources(self):
        from apps.pagos import ledger

        with mock.patch.object(ledger, "PAGE_SIZE", 2):
            p1, p2 = self.rows(page=1), self.rows(page=2)
        self.assertEqual((len(p1["results"]), len(p2["results"]), p1["count"]), (2, 1, 3))
        keys = [r["key"] for r in p1["results"] + p2["results"]]
        self.assertEqual(len(set(keys)), 3)

    def test_needs_payment_permission(self):
        self.assertEqual(APIClient().get(self.URL).status_code, 401)
        self.api.force_authenticate(self.customer)
        self.assertEqual(self.api.get(self.URL).status_code, 403)
