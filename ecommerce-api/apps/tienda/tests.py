import io
import shutil
import tempfile
from datetime import timedelta

from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image

from apps.users.models import User
from apps.users.roles import Role

from .models import Banner, ConfiguracionTienda
from .validators import MaxFileSize

CONFIG_URL = "/api/tienda/config/"


def png_file(name="logo.png"):
    buffer = io.BytesIO()
    Image.new("RGB", (10, 10), "red").save(buffer, "PNG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


class ConfiguracionTiendaModelTests(TestCase):
    def test_row_exists_after_migrate(self):
        # La señal post_migrate la crea al preparar la base de datos.
        self.assertEqual(ConfiguracionTienda.objects.count(), 1)

    def test_load_creates_row_when_missing_and_is_stable(self):
        ConfiguracionTienda.objects.all().delete()  # QuerySet.delete no pasa por el modelo
        self.assertEqual(ConfiguracionTienda.objects.count(), 0)
        first = ConfiguracionTienda.load()
        second = ConfiguracionTienda.load()
        self.assertEqual(first.pk, 1)
        self.assertEqual(second.pk, 1)
        self.assertEqual(ConfiguracionTienda.objects.count(), 1)

    def test_defaults(self):
        config = ConfiguracionTienda.load()
        self.assertEqual(config.name, "Mi tienda")
        self.assertEqual(config.currency, "MXN")
        self.assertEqual(config.theme_mode, "light")
        self.assertTrue(config.enable_delivery)
        self.assertFalse(config.maintenance_mode)

    def test_save_always_uses_the_single_row(self):
        ConfiguracionTienda.objects.all().delete()
        config = ConfiguracionTienda(pk=5, name="Abarrotes Doña Mary")
        config.save()
        self.assertEqual(config.pk, 1)
        self.assertEqual(ConfiguracionTienda.objects.count(), 1)
        self.assertEqual(ConfiguracionTienda.load().name, "Abarrotes Doña Mary")

    def test_new_instance_cannot_overwrite_existing_configuration(self):
        ConfiguracionTienda.load()
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ConfiguracionTienda(name="Otra tienda").save()
        self.assertEqual(ConfiguracionTienda.load().name, "Mi tienda")

    def test_loaded_instance_can_be_edited_repeatedly(self):
        config = ConfiguracionTienda.load()
        config.name = "Uno"
        config.save()
        config.name = "Dos"
        config.save()
        self.assertEqual(ConfiguracionTienda.load().name, "Dos")

    def test_cannot_be_deleted(self):
        with self.assertRaises(ValueError):
            ConfiguracionTienda.load().delete()
        self.assertEqual(ConfiguracionTienda.objects.count(), 1)

    def test_database_blocks_a_second_row(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                # bulk_create se salta save(): la regla debe vivir en la base de datos.
                ConfiguracionTienda.objects.bulk_create([ConfiguracionTienda(pk=2)])

    def test_colors_are_saved_uppercase(self):
        config = ConfiguracionTienda.load()
        config.primary_color = "#1a2b3c"
        config.save()
        config.refresh_from_db()
        self.assertEqual(config.primary_color, "#1A2B3C")

    def test_color_validation(self):
        config = ConfiguracionTienda.load()
        for bad in ("azul", "#12345", "1976D2", "#GGGGGG", "#1976D2FF"):
            config.primary_color = bad
            with self.assertRaises(ValidationError, msg=bad) as ctx:
                config.full_clean()
            self.assertIn("primary_color", ctx.exception.message_dict)
        config.primary_color = "#1a2b3c"
        config.full_clean()  # no debe lanzar

    def test_button_radius_limit(self):
        config = ConfiguracionTienda.load()
        config.button_radius = 33
        with self.assertRaises(ValidationError) as ctx:
            config.full_clean()
        self.assertIn("button_radius", ctx.exception.message_dict)
        config.button_radius = 32
        config.full_clean()

    def test_font_must_be_one_of_the_choices(self):
        config = ConfiguracionTienda.load()
        config.font_family = "Comic Sans"
        with self.assertRaises(ValidationError) as ctx:
            config.full_clean()
        self.assertIn("font_family", ctx.exception.message_dict)

    def test_max_file_size_validator(self):
        limit = MaxFileSize(2)
        limit(SimpleUploadedFile("ok.png", b"x" * 1024))
        with self.assertRaises(ValidationError):
            limit(SimpleUploadedFile("grande.png", b"x" * (2 * 1024 * 1024 + 1)))

    def test_logo_is_stored_under_tienda_logo(self):
        media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        with override_settings(MEDIA_ROOT=media):
            config = ConfiguracionTienda.load()
            config.logo = png_file()
            config.save()
            self.assertTrue(config.logo.name.startswith("tienda/logo/"))
            self.assertTrue(config.logo.storage.exists(config.logo.name))


class BannerTests(TestCase):
    def make(self, **kwargs):
        kwargs.setdefault("image", "tienda/banners/demo.png")
        return Banner.objects.create(**kwargs)

    def test_visibles_filters_by_active_flag_and_dates(self):
        now = timezone.now()
        day = timedelta(days=1)
        activo = self.make(title="activo")
        self.make(title="apagado", is_active=False)
        self.make(title="futuro", starts_at=now + day)
        self.make(title="vencido", ends_at=now - day)
        en_rango = self.make(title="en rango", starts_at=now - day, ends_at=now + day)

        titulos = set(Banner.objects.visibles().values_list("title", flat=True))
        self.assertEqual(titulos, {activo.title, en_rango.title})

    def test_ordering_by_order_field(self):
        self.make(title="tercero", order=3)
        self.make(title="primero", order=1)
        self.make(title="segundo", order=2)
        self.assertEqual(
            list(Banner.objects.values_list("title", flat=True)),
            ["primero", "segundo", "tercero"],
        )

    def test_str(self):
        self.assertEqual(str(self.make(title="Ofertas")), "Ofertas")
        self.assertTrue(str(self.make()).startswith("Banner "))


class ConfigApiTests(TestCase):
    def test_is_public_and_returns_expected_shape(self):
        response = self.client.get(CONFIG_URL)  # sin iniciar sesión
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(
            set(data),
            {
                "name", "slogan", "description", "logo", "logo_dark", "favicon", "currency",
                "contact", "social", "theme", "modules", "seo", "checkout", "banners",
            },
        )
        self.assertEqual(
            set(data["theme"]),
            {
                "mode", "primary", "secondary", "background", "text",
                "fontFamily", "headingFont", "headerStyle", "buttonRadius",
            },
        )
        self.assertEqual(
            set(data["modules"]),
            {"reviews", "coupons", "guestCheckout", "delivery", "pickup", "maintenance", "customerApproval"},
        )

    def test_reflects_changes_made_to_the_configuration(self):
        config = ConfiguracionTienda.load()
        config.name = "Tecno Express"
        config.primary_color = "#ff5722"
        config.font_family = "Poppins"
        config.button_radius = 20
        config.enable_reviews = True
        config.maintenance_mode = True
        config.save()

        data = self.client.get(CONFIG_URL).json()
        self.assertEqual(data["name"], "Tecno Express")
        self.assertEqual(data["theme"]["primary"], "#FF5722")
        self.assertEqual(data["theme"]["fontFamily"], "Poppins")
        self.assertEqual(data["theme"]["buttonRadius"], 20)
        self.assertTrue(data["modules"]["reviews"])
        self.assertTrue(data["modules"]["maintenance"])

    @override_settings(STRIPE_SECRET_KEY="", STRIPE_PUBLISHABLE_KEY="")  # que no dependa del .env
    def test_checkout_settings(self):
        checkout = self.client.get(CONFIG_URL).json()["checkout"]
        self.assertEqual(
            checkout,
            {
                "shippingFlatRate": "0.00", "freeShippingFrom": None, "minOrderAmount": "0.00",
                "card": {"enabled": False, "publishableKey": ""},
            },
        )
        config = ConfiguracionTienda.load()
        config.shipping_flat_rate = 49
        config.free_shipping_threshold = 500
        config.min_order_amount = 100
        config.save()
        checkout = self.client.get(CONFIG_URL).json()["checkout"]
        self.assertEqual(
            checkout,
            {
                "shippingFlatRate": "49.00", "freeShippingFrom": "500.00", "minOrderAmount": "100.00",
                "card": {"enabled": False, "publishableKey": ""},
            },
        )

    def test_images_are_null_when_not_uploaded(self):
        data = self.client.get(CONFIG_URL).json()
        self.assertIsNone(data["logo"])
        self.assertIsNone(data["favicon"])

    def test_banners_are_absolute_urls_and_only_visible_ones(self):
        Banner.objects.create(title="Visible", image="tienda/banners/a.png", order=1)
        Banner.objects.create(title="Oculto", image="tienda/banners/b.png", is_active=False)

        banners = self.client.get(CONFIG_URL).json()["banners"]
        self.assertEqual([b["title"] for b in banners], ["Visible"])
        self.assertTrue(banners[0]["image"].startswith("http://testserver/"))
        self.assertTrue(banners[0]["image"].endswith("tienda/banners/a.png"))
        self.assertIsNone(banners[0]["mobile_image"])

    def test_does_not_expose_internal_fields(self):
        text = self.client.get(CONFIG_URL).content.decode()
        for internal in ("created_at", "updated_at"):
            self.assertNotIn(internal, text)

    def test_only_get_is_allowed(self):
        self.assertEqual(self.client.post(CONFIG_URL, {}).status_code, 405)
        self.assertEqual(self.client.delete(CONFIG_URL).status_code, 405)


class RolesAndAdminTests(TestCase):
    def test_admin_role_can_edit_store_settings_but_not_add_or_delete_them(self):
        call_command("create_roles", verbosity=0)
        codes = set(
            Group.objects.get(name=Role.ADMIN).permissions.values_list(
                "codename", flat=True
            )
        )
        self.assertIn("view_configuraciontienda", codes)
        self.assertIn("change_configuraciontienda", codes)
        self.assertNotIn("add_configuraciontienda", codes)
        self.assertNotIn("delete_configuraciontienda", codes)
        for action in ("view", "add", "change", "delete"):
            self.assertIn(f"{action}_banner", codes)

    def test_other_roles_have_no_store_permissions(self):
        call_command("create_roles", verbosity=0)
        for role in (Role.CATALOG_MANAGER, Role.ORDER_MANAGER, Role.COURIER, Role.CUSTOMER):
            codes = Group.objects.get(name=role).permissions.values_list(
                "codename", flat=True
            )
            self.assertFalse(
                [c for c in codes if "configuraciontienda" in c or "banner" in c], role
            )

    def test_admin_goes_straight_to_the_single_settings_form(self):
        superuser = User.objects.create_superuser("root@example.com", "Secreta-123")
        self.client.force_login(superuser)

        response = self.client.get("/admin/tienda/configuraciontienda/")
        self.assertRedirects(
            response,
            "/admin/tienda/configuraciontienda/1/change/",
            fetch_redirect_response=False,
        )
        self.assertEqual(
            self.client.get("/admin/tienda/configuraciontienda/1/change/").status_code, 200
        )
        # No se puede crear una segunda configuración.
        self.assertEqual(
            self.client.get("/admin/tienda/configuraciontienda/add/").status_code, 403
        )
        # La lista de banners abre bien.
        self.assertEqual(self.client.get("/admin/tienda/banner/").status_code, 200)
