from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .models import User
from .roles import Role
from .services import create_staff_member, register_customer

URL = "/api/auth/admin/team/"


class TeamTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("create_roles", verbosity=0)
        cls.admin = create_staff_member(email="admin@example.com", password="x", role=Role.ADMIN)
        cls.orders = create_staff_member(email="pedidos@example.com", password="x", role=Role.ORDER_MANAGER)
        cls.customer = register_customer(email="cli@example.com", password="x")

    def api(self, user=None):
        client = APIClient()
        if user:
            client.force_authenticate(user)
        return client

    def payload(self, **kw):
        return {"email": "nuevo@example.com", "first_name": "Ana", "role": Role.CATALOG_MANAGER,
                "password": "Clave-segura-2026", **kw}

    def test_only_admin_can_use_it(self):
        self.assertEqual(self.api().get(URL).status_code, 401)
        for user in (self.customer, self.orders):
            self.assertEqual(self.api(user).get(URL).status_code, 403)
            self.assertEqual(self.api(user).post(URL, self.payload(), format="json").status_code, 403)
        self.assertEqual(self.api(self.admin).get(URL).status_code, 200)

    def test_list_shows_staff_only_with_role(self):
        res = self.api(self.admin).get(URL)
        self.assertEqual({m["email"]: m["role"] for m in res.data},
                         {"admin@example.com": Role.ADMIN, "pedidos@example.com": Role.ORDER_MANAGER})
        self.assertNotIn("password", res.data[0])

    def test_create_member_who_can_log_in_with_their_role(self):
        res = self.api(self.admin).post(URL, self.payload(email="Nuevo@Example.com"), format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["role"], Role.CATALOG_MANAGER)
        user = User.objects.get(email="nuevo@example.com")
        self.assertTrue(user.check_password("Clave-segura-2026"))
        self.assertTrue(user.has_perm("catalogo.add_product"))
        self.assertFalse(user.has_perm("pedidos.change_order"))

    def test_create_validations(self):
        client = self.api(self.admin)
        self.assertEqual(client.post(URL, self.payload(email="ADMIN@example.com"), format="json").status_code, 400)
        self.assertEqual(client.post(URL, self.payload(password="123"), format="json").status_code, 400)
        no_pass = self.payload(); no_pass.pop("password")
        self.assertEqual(client.post(URL, no_pass, format="json").status_code, 400)
        self.assertEqual(client.post(URL, self.payload(role="Cliente"), format="json").status_code, 400)

    def test_change_role_and_deactivate(self):
        client = self.api(self.admin)
        res = client.patch(f"{URL}{self.orders.pk}/", {"role": Role.CATALOG_MANAGER}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["role"], Role.CATALOG_MANAGER)
        self.assertEqual(self.orders.groups.count(), 1)
        res = client.patch(f"{URL}{self.orders.pk}/", {"is_active": False}, format="json")
        self.assertFalse(res.data["is_active"])

    def test_email_cannot_change(self):
        res = self.api(self.admin).patch(f"{URL}{self.orders.pk}/", {"email": "otro@example.com"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_cannot_demote_or_deactivate_yourself(self):
        client = self.api(self.admin)
        self.assertEqual(client.patch(f"{URL}{self.admin.pk}/", {"is_active": False}, format="json").status_code, 400)
        self.assertEqual(client.patch(f"{URL}{self.admin.pk}/", {"role": Role.ORDER_MANAGER}, format="json").status_code, 400)

    def test_admin_can_demote_another_admin_only_while_another_remains(self):
        second = create_staff_member(email="admin2@example.com", password="x", role=Role.ADMIN)
        # el segundo admin intenta quitarle el rol al primero: permitido porque queda él
        res = self.api(second).patch(f"{URL}{self.admin.pk}/", {"role": Role.CATALOG_MANAGER}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        # ahora `second` es el único administrador: el viejo admin (ya sin permisos) no puede tocarlo
        self.assertEqual(self.api(self.admin).patch(f"{URL}{second.pk}/", {"is_active": False}, format="json").status_code, 403)

    def test_set_password(self):
        client = self.api(self.admin)
        url = f"{URL}{self.orders.pk}/set-password/"
        self.assertEqual(client.post(url, {"password": "123"}, format="json").status_code, 400)
        self.assertEqual(client.post(url, {"password": "Otra-clave-2026"}, format="json").status_code, 204)
        self.orders.refresh_from_db()
        self.assertTrue(self.orders.check_password("Otra-clave-2026"))
        self.assertEqual(self.api(self.orders).post(url, {"password": "Otra-clave-2026"}, format="json").status_code, 403)
