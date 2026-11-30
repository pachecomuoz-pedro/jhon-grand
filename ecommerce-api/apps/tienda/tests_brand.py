from django.core.management import call_command

from .models import ConfiguracionTienda
from .tests_admin import CONFIG, StaffBase


class BrandTests(StaffBase):
    def apply(self, *args):
        call_command("apply_brand", "jhon_grand", *args, verbosity=0)
        return ConfiguracionTienda.load()

    def test_apply_brand_sets_theme_and_logos(self):
        config = self.apply()
        self.assertEqual(config.name, "Jhon Grand")
        self.assertEqual(config.primary_color, "#1B1C4B")
        self.assertEqual(config.secondary_color, "#D4AF37")
        self.assertEqual(config.heading_font, "Cinzel")
        self.assertEqual(config.font_family, "Montserrat")
        self.assertEqual(config.header_style, "dark")
        self.assertTrue(config.logo and config.logo_dark and config.favicon)
        self.assertFalse(config.brand_locked)

    def test_public_config_exposes_brand_theme(self):
        self.apply()
        public = self.api().get("/api/tienda/config/").data
        self.assertEqual(public["theme"]["headingFont"], "Cinzel")
        self.assertEqual(public["theme"]["headerStyle"], "dark")
        self.assertTrue(public["logo_dark"].endswith(".png"))

    def test_heading_font_defaults_to_body_font(self):
        self.assertEqual(self.api().get("/api/tienda/config/").data["theme"]["headingFont"], ConfiguracionTienda.load().font_family)

    def test_lock_blocks_theme_changes_but_not_content(self):
        self.apply("--lock")
        res = self.api(self.admin).patch(
            CONFIG, {"primary_color": "#FF0000", "font_family": "Lato", "header_style": "light", "slogan": "Nuevo eslogan", "button_radius": 30},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        config = ConfiguracionTienda.load()
        self.assertEqual(config.primary_color, "#1B1C4B")
        self.assertEqual(config.font_family, "Montserrat")
        self.assertEqual(config.header_style, "dark")
        self.assertEqual(config.button_radius, 6)
        self.assertEqual(config.slogan, "Nuevo eslogan")  # el contenido sí se edita
        self.assertTrue(self.api(self.admin).get(CONFIG).data["brand_locked"])

    def test_unlocked_brand_is_editable_and_unlock_flag(self):
        self.apply("--lock")
        self.apply("--unlock")
        res = self.api(self.admin).patch(CONFIG, {"primary_color": "#ff0000"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(ConfiguracionTienda.load().primary_color, "#FF0000")

    def test_setup_store_accepts_brand(self):
        call_command("setup_store", brand="jhon_grand", lock_brand=True, verbosity=0)
        config = ConfiguracionTienda.load()
        self.assertEqual(config.name, "Jhon Grand")
        self.assertTrue(config.brand_locked)
