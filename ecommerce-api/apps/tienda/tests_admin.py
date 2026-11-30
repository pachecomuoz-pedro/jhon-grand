import shutil
import tempfile

from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.users.roles import Role
from apps.users.services import create_staff_member, register_customer

from .models import Banner, ConfiguracionTienda
from .tests import png_file

CONFIG = "/api/tienda/admin/config/"
BANNERS = "/api/tienda/admin/banners/"


class StaffBase(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("create_roles", verbosity=0)
        cls.admin = create_staff_member(email="admin@example.com", password="x", role=Role.ADMIN)
        cls.catalog = create_staff_member(email="cat@example.com", password="x", role=Role.CATALOG_MANAGER)
        cls.customer = register_customer(email="cli@example.com", password="x")

    def setUp(self):
        media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        override = override_settings(MEDIA_ROOT=media)
        override.enable()
        self.addCleanup(override.disable)

    def api(self, user=None):
        client = APIClient()
        if user:
            client.force_authenticate(user)
        return client


class ConfigStaffTests(StaffBase):
    def test_only_admin_can_read_and_write(self):
        self.assertEqual(self.api().get(CONFIG).status_code, 401)
        for user in (self.customer, self.catalog):
            self.assertEqual(self.api(user).get(CONFIG).status_code, 403)
            self.assertEqual(self.api(user).patch(CONFIG, {"name": "X"}, format="json").status_code, 403)
        self.assertEqual(self.api(self.admin).get(CONFIG).status_code, 200)

    def test_patch_updates_and_public_config_reflects_it(self):
        res = self.api(self.admin).patch(
            CONFIG, {"name": "Mi Negocio", "primary_color": "#ff0000", "button_radius": 20, "enable_pickup": True},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        public = self.api().get("/api/tienda/config/").data
        self.assertEqual(public["name"], "Mi Negocio")
        self.assertEqual(public["theme"]["primary"], "#FF0000")
        self.assertEqual(public["theme"]["buttonRadius"], 20)

    def test_invalid_color_and_radius_rejected(self):
        res = self.api(self.admin).patch(CONFIG, {"primary_color": "rojo", "button_radius": 99}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("primary_color", res.data)
        self.assertIn("button_radius", res.data)

    def test_needs_at_least_one_delivery_method(self):
        res = self.api(self.admin).patch(CONFIG, {"enable_delivery": False, "enable_pickup": False}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.api(self.admin).patch(CONFIG, {"enable_delivery": False, "enable_pickup": True}, format="json")
        self.assertEqual(res.status_code, 200)

    def test_upload_and_remove_logo(self):
        client = self.api(self.admin)
        res = client.patch(CONFIG, {"logo": png_file()}, format="multipart")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data["logo"])
        res = client.patch(CONFIG, {"remove_logo": "true"}, format="multipart")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertFalse(res.data["logo"])
        self.assertFalse(ConfiguracionTienda.load().logo)

    def test_cannot_delete_or_post(self):
        client = self.api(self.admin)
        self.assertEqual(client.delete(CONFIG).status_code, 403)
        self.assertEqual(client.post(CONFIG, {}, format="json").status_code, 403)


class BannerStaffTests(StaffBase):
    def test_permissions(self):
        self.assertEqual(self.api().get(BANNERS).status_code, 401)
        self.assertEqual(self.api(self.catalog).get(BANNERS).status_code, 403)
        self.assertEqual(self.api(self.admin).get(BANNERS).status_code, 200)

    def test_crud_with_image(self):
        client = self.api(self.admin)
        res = client.post(BANNERS, {"title": "Oferta", "image": png_file("a.png"), "order": 1}, format="multipart")
        self.assertEqual(res.status_code, 201, res.data)
        pk = res.data["id"]
        res = client.patch(f"{BANNERS}{pk}/", {"is_active": False, "title": "Nueva"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertFalse(Banner.objects.visibles().exists())
        self.assertEqual(client.delete(f"{BANNERS}{pk}/").status_code, 204)

    def test_image_is_required_on_create(self):
        res = self.api(self.admin).post(BANNERS, {"title": "Sin imagen"}, format="multipart")
        self.assertEqual(res.status_code, 400)
        self.assertIn("image", res.data)

    def test_end_must_be_after_start(self):
        res = self.api(self.admin).post(
            BANNERS,
            {"image": png_file(), "starts_at": "2030-01-02T00:00:00Z", "ends_at": "2030-01-01T00:00:00Z"},
            format="multipart",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("ends_at", res.data)

    def test_clear_mobile_image(self):
        client = self.api(self.admin)
        res = client.post(BANNERS, {"image": png_file(), "mobile_image": png_file("m.png")}, format="multipart")
        self.assertTrue(res.data["mobile_image"])
        res = client.patch(f"{BANNERS}{res.data['id']}/", {"clear_mobile_image": "true"}, format="multipart")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertFalse(res.data["mobile_image"])
