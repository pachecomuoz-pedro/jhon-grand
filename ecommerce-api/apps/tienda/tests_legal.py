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


class SeoSettingsTests(TestCase):
    def setUp(self):
        call_command("create_roles", verbosity=0)
        self.admin = create_staff_member(email="a@example.com", password="x", role=Role.ADMIN)

    def test_seo_fields_are_public_and_share_image_is_cropped_to_1200x630(self):
        import io

        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image

        buf = io.BytesIO()
        Image.new("RGB", (3000, 2000), "#1B1C4B").save(buf, "PNG")
        c = APIClient(); c.force_authenticate(self.admin)
        r = c.patch("/api/tienda/admin/config/", {
            "seo_home_title": "Distribuidora | Jhon Grand", "seo_category_suffix": "para farmacias",
            "business_hours": "L-V 9:00-18:00", "service_area": "CDMX",
            "seo_image": SimpleUploadedFile("x.png", buf.getvalue(), content_type="image/png"),
        }, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        data = APIClient().get("/api/tienda/config/").json()
        self.assertEqual(data["seo"]["homeTitle"], "Distribuidora | Jhon Grand")
        self.assertEqual(data["seo"]["categorySuffix"], "para farmacias")
        self.assertEqual(data["contact"]["hours"], "L-V 9:00-18:00")
        from apps.tienda.models import ConfiguracionTienda
        with Image.open(ConfiguracionTienda.load().seo_image.path) as im:
            self.assertEqual(im.size, (1200, 630))

    def test_analytics_id_is_validated_and_public(self):
        c = APIClient(); c.force_authenticate(self.admin)
        self.assertEqual(c.patch("/api/tienda/admin/config/", {"analytics_id": "UA-1"}, format="json").status_code, 400)
        r = c.patch("/api/tienda/admin/config/", {"analytics_id": "G-ABC123XYZ9", "search_console_token": "tok"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        seo = APIClient().get("/api/tienda/config/").json()["seo"]
        self.assertEqual((seo["analyticsId"], seo["searchConsole"]), ("G-ABC123XYZ9", "tok"))
