from django.contrib.auth.models import Group
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.catalogo.models import StockMovement
from apps.catalogo.tests import make_product, make_variant
from apps.notificaciones.models import Notification
from apps.tienda.models import ConfiguracionTienda
from apps.users.models import User
from apps.users.roles import Role
from apps.users.services import register_customer

URL = "/api/catalogo/admin/inventory/"


def staff(role, email):
    user = User.objects.create_user(email=email, password="x")
    user.groups.add(Group.objects.get(name=role))
    return user


@override_settings(NOTIFY_EMAIL_ASYNC=False)
class InventoryTests(TestCase):
    def setUp(self):
        call_command("create_roles", verbosity=0)
        self.admin = staff(Role.ADMIN, "a@example.com")
        self.catalog = staff(Role.CATALOG_MANAGER, "c@example.com")
        self.orders = staff(Role.ORDER_MANAGER, "o@example.com")
        self.customer = register_customer(email="cli@example.com", password="x", first_name="C", last_name="D")
        self.config = ConfiguracionTienda.load()  # umbral 5
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def move(self, variant, qty, reason="adjustment"):
        with self.captureOnCommitCallbacks(execute=True):
            StockMovement.objects.create(variant=variant, quantity=qty, reason=reason, note="t")

    def stock_notes(self, user):
        return list(Notification.objects.filter(user=user, kind="stock").order_by("id"))

    def test_notifies_only_staff_when_crossing_threshold_once(self):
        v = make_variant(make_product("Leche"), "20.00", stock=10)
        self.move(v, -4)  # 6: aún arriba del umbral
        self.assertEqual(self.stock_notes(self.admin), [])
        self.move(v, -2)  # 4: cruza
        notes = self.stock_notes(self.admin)
        self.assertEqual(len(notes), 1)
        self.assertIn("Poco stock", notes[0].title)
        self.assertEqual(notes[0].link, "/admin/inventario")
        self.move(v, -1)  # 3: ya estaba bajo, no repite
        self.assertEqual(len(self.stock_notes(self.admin)), 1)
        self.move(v, -3)  # 0: agotado
        self.assertIn("Agotado", self.stock_notes(self.admin)[-1].title)
        for user in (self.catalog, self.orders):
            self.assertEqual(len(self.stock_notes(user)), 2)
        self.assertEqual(self.stock_notes(self.customer), [])

    def test_restocking_and_untracked_do_not_notify(self):
        v = make_variant(make_product("Pan"), "5.00", stock=2)
        self.move(v, 20)
        free = make_variant(make_product("Servicio"), "5.00")
        free.track_inventory = False
        free.save()
        self.assertEqual(Notification.objects.filter(kind="stock").count(), 0)

    def test_custom_threshold(self):
        self.config.low_stock_threshold = 20
        self.config.save()
        v = make_variant(make_product("Arroz"), "5.00", stock=25)
        self.move(v, -10)
        self.assertEqual(len(self.stock_notes(self.admin)), 1)

    def test_inventory_top_and_rest(self):
        make_variant(make_product("A"), "1.00", stock=0)
        make_variant(make_product("B"), "1.00", stock=3)
        for i in range(12):
            make_variant(make_product(f"Z{i:02d}"), "1.00", stock=50 + i)
        res = self.api.get(URL).json()
        self.assertEqual(res["summary"]["out"], 1)
        self.assertEqual(res["summary"]["low"], 1)
        self.assertEqual([r["product"] for r in res["top"]], ["A", "B"])
        self.assertEqual([r["level"] for r in res["top"]], ["out", "low"])
        self.assertEqual(res["count"], 12)  # el resto sigue visible
        stocks = [r["stock"] for r in res["results"]]
        self.assertEqual(stocks, sorted(stocks))
        self.assertTrue(all(r["level"] == "ok" for r in res["results"]))

    def test_top_limited_to_ten_and_overflow_stays_in_list(self):
        for i in range(13):
            make_variant(make_product(f"L{i:02d}"), "1.00", stock=i % 5 + 1)
        res = self.api.get(URL).json()
        self.assertEqual(len(res["top"]), 10)
        self.assertEqual(res["count"], 3)
        self.assertEqual(sum(1 for r in res["results"] if r["level"] == "low"), 3)

    def test_filters_and_permissions(self):
        make_variant(make_product("Cafe"), "1.00", stock=1)
        make_variant(make_product("Te"), "1.00", stock=40)
        only_low = self.api.get(URL + "?level=low").json()
        self.assertEqual([r["product"] for r in only_low["results"]], ["Cafe"])
        self.assertEqual(only_low["top"], [])
        found = self.api.get(URL + "?search=te").json()
        self.assertEqual(found["top"] + found["results"], found["top"] + found["results"])
        self.assertEqual(APIClient().get(URL).status_code, 401)
        cust = APIClient()
        cust.force_authenticate(self.customer)
        self.assertEqual(cust.get(URL).status_code, 403)
        ped = APIClient()
        ped.force_authenticate(self.orders)
        self.assertEqual(ped.get(URL).status_code, 200)

    def test_dashboard_uses_configured_threshold(self):
        self.config.low_stock_threshold = 2
        self.config.save()
        make_variant(make_product("Poco"), "1.00", stock=2)
        make_variant(make_product("Medio"), "1.00", stock=4)
        data = self.api.get("/api/pedidos/admin/stats/").json()["low_stock"]
        self.assertEqual(data["threshold"], 2)
        self.assertEqual([i["name"] for i in data["items"]], ["Poco"])
