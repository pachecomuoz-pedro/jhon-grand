from datetime import timedelta
from decimal import Decimal
from io import StringIO
from unittest import mock

from django.core import mail
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalogo.tests import make_product, make_variant
from apps.pagos import services as pay_services
from apps.pagos.tests import CardBase
from apps.pedidos import services as order_services
from apps.pedidos.models import Order
from apps.pedidos.tests import OrdersBase
from apps.tienda.models import ConfiguracionTienda
from apps.users.models import User
from apps.users.roles import Role
from apps.users.services import create_staff_member, register_customer

from . import services
from .models import Campaign, Notification

API = "/api/notificaciones/"
K = Notification.Kind
F, M, S = Order.Fulfillment, Order.PaymentMethod, Order.Status


def customer(email, marketing=False, **kw):
    user = register_customer(email=email, password="x", **kw)
    if marketing:
        user.customer_profile.accepts_marketing = True
        user.customer_profile.save()
    return user


class MyNotificationsTests(TestCase):
    def setUp(self):
        self.ana = customer("ana@example.com")
        self.luis = customer("luis@example.com")
        self.api = APIClient()
        self.api.force_authenticate(self.ana)

    def test_requires_login(self):
        self.assertEqual(APIClient().get(API).status_code, 401)
        self.assertEqual(APIClient().get(API + "unread-count/").status_code, 401)

    def test_lists_only_my_notifications_newest_first(self):
        services.notify(self.ana, K.SYSTEM, "Vieja")
        services.notify(self.ana, K.ORDER, "Nueva", "Cuerpo", link="/cuenta/pedidos/P000001")
        services.notify(self.luis, K.SYSTEM, "De Luis")
        data = self.api.get(API).json()
        self.assertEqual([n["title"] for n in data["results"]], ["Nueva", "Vieja"])
        self.assertEqual(data["results"][0]["read"], False)
        self.assertEqual(data["results"][0]["link"], "/cuenta/pedidos/P000001")

    def test_unread_filter_count_and_mark_read(self):
        first = services.notify(self.ana, K.SYSTEM, "Uno")
        services.notify(self.ana, K.SYSTEM, "Dos")
        self.assertEqual(self.api.get(API + "unread-count/").json(), {"count": 2})
        res = self.api.post(f"{API}{first.pk}/read/")
        self.assertEqual((res.status_code, res.json()["read"]), (200, True))
        self.assertEqual(self.api.get(API + "unread-count/").json(), {"count": 1})
        self.assertEqual([n["title"] for n in self.api.get(API + "?unread=1").json()["results"]], ["Dos"])
        # marcar dos veces no cambia la fecha de lectura
        read_at = Notification.objects.get(pk=first.pk).read_at
        self.api.post(f"{API}{first.pk}/read/")
        self.assertEqual(Notification.objects.get(pk=first.pk).read_at, read_at)

    def test_read_all_only_touches_mine(self):
        services.notify(self.ana, K.SYSTEM, "A1")
        services.notify(self.ana, K.SYSTEM, "A2")
        theirs = services.notify(self.luis, K.SYSTEM, "L1")
        self.assertEqual(self.api.post(API + "read-all/").status_code, 200)
        self.assertEqual(services.unread_count(self.ana), 0)
        theirs.refresh_from_db()
        self.assertIsNone(theirs.read_at)

    def test_cannot_read_or_delete_someone_elses(self):
        theirs = services.notify(self.luis, K.SYSTEM, "Privada")
        self.assertEqual(self.api.post(f"{API}{theirs.pk}/read/").status_code, 404)
        self.assertEqual(self.api.delete(f"{API}{theirs.pk}/").status_code, 404)
        self.assertTrue(Notification.objects.filter(pk=theirs.pk).exists())

    def test_delete_mine(self):
        mine = services.notify(self.ana, K.SYSTEM, "Borrable")
        self.assertEqual(self.api.delete(f"{API}{mine.pk}/").status_code, 204)
        self.assertFalse(Notification.objects.filter(pk=mine.pk).exists())


class CampaignTests(TestCase):
    def setUp(self):
        call_command("create_roles", verbosity=0)
        self.admin = create_staff_member(email="admin@example.com", password="x", role=Role.ADMIN)
        self.orders_staff = create_staff_member(email="pedidos@example.com", password="x", role=Role.ORDER_MANAGER)
        self.optin = customer("optin@example.com", marketing=True, first_name="Ana")
        self.optout = customer("optout@example.com")
        self.inactive = customer("inactivo@example.com", marketing=True)
        User.objects.filter(pk=self.inactive.pk).update(is_active=False)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)
        self.payload = {"title": "Oferta", "body": "20% en todo", "link": "/productos", "audience": "all"}

    def send(self, **extra):
        return self.api.post(API + "admin/campaigns/", {**self.payload, **extra}, format="json")

    def test_only_admin_can_send_and_view(self):
        for user in (None, self.orders_staff, self.optin):
            client = APIClient()
            if user:
                client.force_authenticate(user)
            self.assertIn(client.post(API + "admin/campaigns/", self.payload, format="json").status_code, (401, 403))
            self.assertIn(client.get(API + "admin/campaigns/").status_code, (401, 403))
            self.assertIn(client.get(API + "admin/campaigns/customers/?search=ana").status_code, (401, 403))
        self.assertEqual(Campaign.objects.count(), 0)

    def test_promotional_to_all_reaches_only_opted_in_active_customers(self):
        res = self.send()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["recipients_count"], 1)
        note = Notification.objects.get()
        self.assertEqual((note.user, note.kind, note.title, note.link), (self.optin, K.PROMO, "Oferta", "/productos"))
        self.assertEqual(Campaign.objects.get().created_by, self.admin)

    def test_non_promotional_notice_reaches_every_active_customer(self):
        res = self.send(promotional=False, title="Cerramos el lunes")
        self.assertEqual(res.json()["recipients_count"], 2)
        self.assertEqual(set(Notification.objects.values_list("user__email", flat=True)),
                         {"optin@example.com", "optout@example.com"})
        self.assertEqual(Notification.objects.first().kind, K.SYSTEM)

    def test_staff_never_receive_customer_campaigns(self):
        self.send(promotional=False)
        self.assertFalse(Notification.objects.filter(user__in=[self.admin, self.orders_staff]).exists())

    def test_buyers_audience_ignores_cancelled_only_and_never_bought(self):
        config = ConfiguracionTienda.load()
        config.enable_pickup = True
        config.save()
        milk = make_variant(make_product("Leche"), "25.00", stock=10)
        buyer = customer("compra@example.com")
        canceller = customer("cancela@example.com")
        customer("nunca@example.com")
        for user in (buyer, canceller):
            order_services.add_to_cart(user, milk, 1)
            order = order_services.create_order(user, fulfillment=F.PICKUP, payment_method=M.CASH)
            if user is canceller:
                order_services.change_status(order, S.CANCELLED)
        res = self.send(audience="buyers", promotional=False)
        self.assertEqual(res.json()["recipients_count"], 1)
        self.assertEqual(Notification.objects.get().user, buyer)

    def test_chosen_customers_get_it_even_without_promo_opt_in(self):
        res = self.send(audience="users", user_ids=[self.optout.pk, self.inactive.pk])
        self.assertEqual(res.json()["recipients_count"], 1)  # el inactivo se omite
        self.assertEqual(Notification.objects.get().user, self.optout)

    def test_chosen_audience_needs_people(self):
        self.assertEqual(self.send(audience="users", user_ids=[]).status_code, 400)

    def test_empty_audience_is_rejected_and_nothing_is_created(self):
        Notification.objects.all().delete()
        User.objects.filter(pk=self.optin.pk).update(is_active=False)
        res = self.send()
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Campaign.objects.count(), 0)

    def test_link_must_be_safe(self):
        for bad in ("javascript:alert(1)", "//evil.com", "ftp://x.com", "/a b", "data:text/html,x"):
            self.assertEqual(self.send(link=bad).status_code, 400, bad)
        for good in ("", "/productos", "https://ejemplo.com/promo"):
            self.assertEqual(self.send(link=good).status_code, 201, good)

    def test_title_and_body_are_required_and_limited(self):
        self.assertEqual(self.send(title="  ").status_code, 400)
        self.assertEqual(self.send(body="x" * 501).status_code, 400)
        self.assertEqual(self.send(title="x" * 121).status_code, 400)

    def test_history_and_audience_count_and_customer_search(self):
        self.send()
        history = self.api.get(API + "admin/campaigns/").json()["results"]
        self.assertEqual((history[0]["title"], history[0]["recipients_count"], history[0]["created_by_name"]),
                         ("Oferta", 1, "admin@example.com"))
        count = self.api.get(API + "admin/campaigns/audience/?audience=all&promotional=1").json()
        self.assertEqual(count, {"count": 1})
        count = self.api.get(API + "admin/campaigns/audience/?audience=all&promotional=0").json()
        self.assertEqual(count, {"count": 2})
        self.assertEqual(self.api.get(API + "admin/campaigns/audience/?audience=users").status_code, 400)
        found = self.api.get(API + "admin/campaigns/customers/?search=optout").json()
        self.assertEqual([c["email"] for c in found], ["optout@example.com"])
        self.assertEqual(self.api.get(API + "admin/campaigns/customers/?search=a").json(), [])
        # el personal no aparece al buscar clientes
        self.assertEqual(self.api.get(API + "admin/campaigns/customers/?search=admin").json(), [])


@override_settings(NOTIFY_EMAIL_ASYNC=False)
class OrderNoticesTests(OrdersBase):
    """Cada evento de un pedido deja aviso en la campana y, si es importante, un correo."""

    def run_commits(self):
        return self.captureOnCommitCallbacks(execute=True)

    def titles(self):
        return list(Notification.objects.filter(user=self.customer).order_by("id").values_list("title", flat=True))

    def test_cash_order_sends_notification_and_confirmation_email(self):
        with self.run_commits():
            order = self.place(items=[(self.milk, 2), (self.bread, 1)])
        self.assertEqual(self.titles(), [f"Recibimos tu pedido {order.number}"])
        note = Notification.objects.get()
        self.assertEqual((note.kind, note.link), (K.ORDER, f"/cuenta/pedidos/{order.number}"))
        self.assertEqual(len(mail.outbox), 1)
        msg = mail.outbox[0]
        self.assertEqual(msg.to, ["cliente@example.com"])
        self.assertIn(order.number, msg.subject)
        self.assertIn(self.config.name, msg.subject)
        for text in (msg.body, msg.alternatives[0][0]):
            self.assertIn("Leche", text)
            self.assertIn("Pan", text)
            self.assertIn("$90.50 MXN", text)  # 60.50 + 30 de envío
            self.assertIn("Reforma", text)
        self.assertIn(f"/cuenta/pedidos/{order.number}", msg.alternatives[0][0])

    def test_email_uses_store_branding_and_escapes_product_names(self):
        self.config.primary_color = "#FF5500"
        self.config.save()
        hostile = make_variant(make_product("<script>alert(1)</script>"), "5.00", stock=3)
        with self.run_commits():
            self.place(items=[(hostile, 1)])
        html = mail.outbox[0].alternatives[0][0]
        self.assertIn("#FF5500", html)
        self.assertNotIn("<script>alert(1)</script>", html)
        self.assertIn("&lt;script&gt;", html)

    def test_card_order_only_notifies_until_it_is_paid(self):
        with override_settings(STRIPE_SECRET_KEY="sk_test_x"), self.run_commits():
            order = self.place(payment=M.CARD, fulfillment=F.PICKUP)
        self.assertEqual(mail.outbox, [])
        note = Notification.objects.get()
        self.assertIn("pago", note.body.lower())
        self.assertEqual(note.link, f"/checkout/pago/{order.number}")

    def test_status_changes_notify_and_only_important_ones_email(self):
        with self.run_commits():
            order = self.place(fulfillment=F.PICKUP)
        mail.outbox.clear()
        sent = []
        for status in (S.CONFIRMED, S.PREPARING, S.READY, S.DELIVERED):
            with self.run_commits():
                order_services.change_status(order, status)
            sent.append(len(mail.outbox))
        # confirmado: correo; preparando: no; listo para recoger: correo; entregado: correo
        self.assertEqual(sent, [1, 1, 2, 3])
        self.assertEqual(len(self.titles()), 5)  # recibido + 4 cambios
        self.assertIn("listo para recoger", self.titles()[3])

    def test_delivery_flow_emails_shipped_but_not_ready(self):
        with self.run_commits():
            order = self.place()
        mail.outbox.clear()
        for status in (S.CONFIRMED, S.PREPARING, S.READY):
            with self.run_commits():
                order_services.change_status(order, status)
        self.assertEqual(len(mail.outbox), 1)  # solo «confirmado»
        with self.run_commits():
            order_services.change_status(order, S.SHIPPED)
        self.assertEqual(len(mail.outbox), 2)
        self.assertIn("va en camino", mail.outbox[-1].subject)

    def test_cancellation_notifies_and_emails(self):
        with self.run_commits():
            order = self.place()
        mail.outbox.clear()
        with self.run_commits():
            order_services.customer_cancel(order, self.customer)
        self.assertIn("cancelado", self.titles()[-1])
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("cancelado", mail.outbox[0].subject)

    def test_marking_cash_order_paid_notifies_without_email(self):
        with self.run_commits():
            order = self.place()
        mail.outbox.clear()
        with self.run_commits():
            order_services.mark_paid(order)
        self.assertIn("Pago recibido", self.titles()[-1])
        self.assertEqual(mail.outbox, [])

    def test_a_broken_mail_server_never_breaks_the_order(self):
        with mock.patch("django.core.mail.EmailMultiAlternatives.send", side_effect=OSError("smtp caído")), \
                self.assertLogs("apps.notificaciones", level="ERROR"):
            with self.run_commits():
                order = self.place()
                order_services.change_status(order, S.CONFIRMED)
        self.assertEqual(Order.objects.get(pk=order.pk).status, S.CONFIRMED)
        self.assertEqual(len(self.titles()), 2)  # los avisos de la web sí se crean

    def test_a_failure_while_building_the_notice_never_breaks_the_order(self):
        with mock.patch("apps.notificaciones.services.notify", side_effect=RuntimeError("boom")), \
                self.assertLogs("apps.notificaciones", level="ERROR"):
            with self.run_commits():
                order = self.place()
        self.assertTrue(Order.objects.filter(pk=order.pk).exists())

    def test_async_mode_sends_from_a_thread(self):
        with override_settings(NOTIFY_EMAIL_ASYNC=True), mock.patch("apps.notificaciones.emails.threading.Thread") as thread:
            with self.run_commits():
                self.place()
        thread.assert_called_once()
        thread.return_value.start.assert_called_once()


@override_settings(NOTIFY_EMAIL_ASYNC=False)
class PaymentNoticesTests(CardBase):
    def test_card_payment_emails_confirmation_once(self):
        with self.captureOnCommitCallbacks(execute=True):
            order = self.card_order()
        self.assertEqual(mail.outbox, [])
        with self.captureOnCommitCallbacks(execute=True):
            payment, _ = pay_services.start_payment(self.customer, order)
            self.fake.succeed(payment.stripe_payment_intent_id)
            pay_services.sync_payment(payment.stripe_payment_intent_id)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Pago recibido", mail.outbox[0].subject)
        self.assertIn(order.number, mail.outbox[0].body)
        # Stripe reenvía el mismo evento: no se avisa dos veces
        with self.captureOnCommitCallbacks(execute=True):
            pay_services.sync_payment(payment.stripe_payment_intent_id)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(Notification.objects.filter(title__startswith="Pago recibido").count(), 1)

    def test_refund_notifies_and_emails_the_amount(self):
        with self.captureOnCommitCallbacks(execute=True):
            order, payment = self.paid_order()
        mail.outbox.clear()
        with self.captureOnCommitCallbacks(execute=True):
            pay_services.refund_payment(payment, amount=Decimal("10.00"))
        note = Notification.objects.filter(title__startswith="Reembolso").get()
        self.assertEqual(note.title, "Reembolso de $10.00 MXN")
        self.assertEqual(note.user, self.customer)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("$10.00 MXN", mail.outbox[0].subject)


class PruneCommandTests(TestCase):
    def test_deletes_old_read_and_very_old_unread_only(self):
        user = customer("ana@example.com")
        now = timezone.now()
        old_read = services.notify(user, K.SYSTEM, "vieja leída")
        old_unread = services.notify(user, K.SYSTEM, "vieja sin leer")
        very_old_unread = services.notify(user, K.SYSTEM, "muy vieja")
        fresh = services.notify(user, K.SYSTEM, "reciente")
        Notification.objects.filter(pk=old_read.pk).update(created_at=now - timedelta(days=100), read_at=now)
        Notification.objects.filter(pk=old_unread.pk).update(created_at=now - timedelta(days=100))
        Notification.objects.filter(pk=very_old_unread.pk).update(created_at=now - timedelta(days=400))
        out = StringIO()
        call_command("prune_notifications", stdout=out)
        self.assertEqual(set(Notification.objects.values_list("pk", flat=True)), {old_unread.pk, fresh.pk})
        self.assertIn("2", out.getvalue())


class MarketingConsentTests(TestCase):
    """El cliente decide si recibe promociones: sin esto las campañas promocionales no llegarían a nadie."""

    REGISTER = {"email": "nueva@example.com", "password": "Clave-segura-123", "first_name": "Nora"}

    def test_registration_is_opt_out_by_default_and_opt_in_when_checked(self):
        api = APIClient()
        res = api.post("/api/auth/register/", self.REGISTER, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertIs(res.json()["user"]["accepts_marketing"], False)
        res = api.post("/api/auth/register/", {**self.REGISTER, "email": "si@example.com", "accepts_marketing": True}, format="json")
        self.assertIs(res.json()["user"]["accepts_marketing"], True)
        self.assertTrue(User.objects.get(email="si@example.com").customer_profile.accepts_marketing)
        self.assertFalse(User.objects.get(email="nueva@example.com").customer_profile.accepts_marketing)

    def test_customer_can_change_it_from_the_profile(self):
        user = customer("ana@example.com")
        api = APIClient()
        api.force_authenticate(user)
        self.assertIs(api.get("/api/auth/me/").json()["accepts_marketing"], False)
        res = api.patch("/api/auth/me/", {"accepts_marketing": True}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertIs(res.json()["accepts_marketing"], True)
        user.customer_profile.refresh_from_db()
        self.assertTrue(user.customer_profile.accepts_marketing)
        # editar otro dato no lo borra
        api.patch("/api/auth/me/", {"first_name": "Anita"}, format="json")
        user.customer_profile.refresh_from_db()
        self.assertTrue(user.customer_profile.accepts_marketing)
        api.patch("/api/auth/me/", {"accepts_marketing": False}, format="json")
        user.customer_profile.refresh_from_db()
        self.assertFalse(user.customer_profile.accepts_marketing)

    def test_staff_without_customer_profile_are_unaffected(self):
        call_command("create_roles", verbosity=0)
        staff = create_staff_member(email="admin@example.com", password="x", role=Role.ADMIN)
        api = APIClient()
        api.force_authenticate(staff)
        body = api.get("/api/auth/me/").json()
        self.assertIsNone(body["accepts_marketing"])
        res = api.patch("/api/auth/me/", {"accepts_marketing": True, "first_name": "Ada"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertFalse(hasattr(User.objects.get(pk=staff.pk), "customer_profile"))

    def test_opt_in_makes_promotions_reach_the_customer(self):
        call_command("create_roles", verbosity=0)
        admin = create_staff_member(email="admin@example.com", password="x", role=Role.ADMIN)
        user = customer("ana@example.com")
        self.assertEqual(services.audience_queryset(Campaign.Audience.ALL, promotional=True).count(), 0)
        APIClient().post("/api/auth/register/", {**self.REGISTER, "accepts_marketing": True}, format="json")
        self.assertEqual(services.audience_queryset(Campaign.Audience.ALL, promotional=True).count(), 1)
        admin_api = APIClient()
        admin_api.force_authenticate(admin)
        res = admin_api.post(API + "admin/campaigns/", {"title": "Oferta", "body": "x", "audience": "all"}, format="json")
        self.assertEqual(res.json()["recipients_count"], 1)
        self.assertFalse(Notification.objects.filter(user=user).exists())
