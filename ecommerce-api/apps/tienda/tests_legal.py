from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from apps.tienda.models import LegalPage
from apps.users.roles import Role
from apps.users.services import create_staff_member


class LegalPageTests(TestCase):
    def setUp(self):
        call_command("create_roles", verbosity=0)
        self.api = APIClient()

    def test_public_page_is_created_as_template(self):
        r = self.api.get("/api/tienda/legal/aviso-de-privacidad/")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["is_template"])
        self.assertEqual(self.api.get("/api/tienda/legal/otra/").status_code, 404)

    def test_only_admin_edits_and_template_flag_clears(self):
        self.api.get("/api/tienda/legal/terminos-y-condiciones/")
        admin = create_staff_member(email="a@example.com", password="x", role=Role.ADMIN)
        other = create_staff_member(email="o@example.com", password="x", role=Role.ORDER_MANAGER)
        url = "/api/tienda/admin/legal/terminos-y-condiciones/"
        c = APIClient(); c.force_authenticate(other)
        self.assertEqual(c.patch(url, {"body": "x"}, format="json").status_code, 403)
        c.force_authenticate(admin)
        self.assertEqual(c.patch(url, {"body": "Texto final del cliente."}, format="json").status_code, 200)
        self.assertFalse(LegalPage.objects.get(slug="terminos-y-condiciones").is_template)
        self.assertEqual(len(c.get("/api/tienda/admin/legal/").json()), 2)
