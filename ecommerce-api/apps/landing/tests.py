import io

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.users.roles import Role
from apps.users.services import create_staff_member

from .models import LandingAsset, LandingSection
from .schema import KEYS
from .services import parse_video_url

PUBLIC = "/api/landing/"
ADMIN = "/api/landing/admin/"


def png(size=(8, 8)):
    buf = io.BytesIO()
    Image.new("RGB", size, "#1B1C4B").save(buf, "PNG")
    return SimpleUploadedFile("foto.png", buf.getvalue(), content_type="image/png")


def mp4(size=2048):
    return SimpleUploadedFile("clip.mp4", b"\x00\x00\x00\x18ftypmp42" + b"\x00" * size, content_type="video/mp4")


@override_settings(MEDIA_ROOT="/tmp/landing_test_media")
class LandingTests(TestCase):
    def setUp(self):
        call_command("create_roles", verbosity=0)
        self.admin = create_staff_member(email="a@example.com", password="x", role=Role.ADMIN)
        self.catalog = create_staff_member(email="c@example.com", password="x", role=Role.CATALOG_MANAGER)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def put(self, key, **body):
        return self.api.put(f"{ADMIN}sections/{key}/", body, format="json")

    def test_public_returns_default_visible_sections_without_login(self):
        data = APIClient().get(PUBLIC).json()["sections"]
        keys = [s["key"] for s in data]
        self.assertEqual(keys[0], "hero")
        self.assertNotIn("video", keys)  # oculta por defecto
        self.assertTrue(data[0]["data"]["title"])

    def test_permissions(self):
        self.assertEqual(APIClient().get(ADMIN).status_code, 401)
        other = APIClient()
        other.force_authenticate(self.catalog)
        self.assertEqual(other.get(ADMIN).status_code, 403)
        self.assertEqual(other.put(f"{ADMIN}sections/hero/", {"enabled": False}, format="json").status_code, 403)
        self.assertEqual(other.post(f"{ADMIN}assets/", {"file": png()}, format="multipart").status_code, 403)
        res = self.api.get(ADMIN).json()
        self.assertEqual([s["key"] for s in res["schema"]], KEYS)
        self.assertEqual(len(res["sections"]), len(KEYS))

    def test_edit_text_and_visibility(self):
        res = self.put("hero", data={"title": "  Hola   mundo ", "stats": [{"value": "1", "label": "a"}, {"value": "", "label": ""}]}, enabled=True)
        self.assertEqual(res.status_code, 200, res.content)
        hero = next(s for s in APIClient().get(PUBLIC).json()["sections"] if s["key"] == "hero")
        self.assertEqual(hero["data"]["title"], "Hola mundo")
        self.assertEqual(hero["data"]["stats"], [{"value": "1", "label": "a"}])  # renglón vacío descartado
        self.put("cta", enabled=False)
        self.assertNotIn("cta", [s["key"] for s in APIClient().get(PUBLIC).json()["sections"]])

    def test_validation(self):
        bad = [
            {"title": "x" * 500},
            {"primary_link": "javascript:alert(1)"},
            {"primary_link": "//evil.com"},
            {"stats": [{"value": "1", "label": "a"}] * 9},
            {"video": {"url": "https://evil.com/video"}},
            {"image": {"asset": 9999}},
        ]
        for data in bad:
            res = self.put("hero", data=data)
            self.assertEqual(res.status_code, 400, data)
            self.assertIn("detail", res.json())
        self.assertEqual(self.put("hero", data={"primary_link": "/tienda", "secondary_link": "#contacto"}).status_code, 200)
        self.assertEqual(self.api.put(f"{ADMIN}sections/nope/", {}, format="json").status_code, 404)

    def test_upload_image_and_use_it(self):
        up = self.api.post(f"{ADMIN}assets/", {"file": png()}, format="multipart")
        self.assertEqual(up.status_code, 201, up.content)
        self.assertEqual(up.json()["kind"], "image")
        self.put("hero", data={"image": {"asset": up.json()["id"]}})
        hero = next(s for s in APIClient().get(PUBLIC).json()["sections"] if s["key"] == "hero")
        self.assertTrue(hero["data"]["image"].endswith(".webp"))
        self.assertIn("640w", hero["data"]["image_srcset"])
        admin_hero = next(s for s in self.api.get(ADMIN).json()["sections"] if s["key"] == "hero")
        self.assertEqual(admin_hero["data"]["image"]["asset"], up.json()["id"])

    def test_images_are_converted_to_light_webp_with_a_small_version(self):
        buf = io.BytesIO()
        big = Image.effect_mandelbrot((2304, 1728), (-2.2, -1.5, 0.8, 1.5), 40).convert("RGB")
        big.save(buf, "JPEG", quality=95)
        up = self.api.post(f"{ADMIN}assets/", {"file": SimpleUploadedFile("grande.jpg", buf.getvalue(), content_type="image/jpeg")}, format="multipart")
        self.assertEqual(up.status_code, 201, up.content)
        asset = LandingAsset.objects.get(pk=up.json()["id"])
        self.assertLessEqual(asset.file.size, 250 * 1024)
        self.assertLess(asset.file_small.size, 100 * 1024)
        with Image.open(asset.file.path) as im:
            self.assertEqual((im.format, max(im.size)), ("WEBP", 1600))
        with Image.open(asset.file_small.path) as im:
            self.assertEqual(max(im.size), 640)

    def test_upload_rejects_bad_files(self):
        bad = [
            SimpleUploadedFile("x.png", b"no soy imagen", content_type="image/png"),
            SimpleUploadedFile("x.exe", b"MZ", content_type="application/octet-stream"),
            SimpleUploadedFile("x.mp4", b"texto cualquiera", content_type="video/mp4"),
        ]
        for f in bad:
            self.assertEqual(self.api.post(f"{ADMIN}assets/", {"file": f}, format="multipart").status_code, 400, f.name)
        self.assertEqual(LandingAsset.objects.count(), 0)

    def test_video_file_and_link(self):
        up = self.api.post(f"{ADMIN}assets/", {"file": mp4()}, format="multipart")
        self.assertEqual(up.status_code, 201, up.content)
        self.put("video", enabled=True, data={"video": {"asset": up.json()["id"]}})
        v = next(s for s in APIClient().get(PUBLIC).json()["sections"] if s["key"] == "video")
        self.assertEqual(v["data"]["video"]["provider"], "file")
        self.put("video", data={"video": {"url": "https://youtu.be/dQw4w9WgXcQ"}})
        v = next(s for s in APIClient().get(PUBLIC).json()["sections"] if s["key"] == "video")
        self.assertEqual(v["data"]["video"], {"provider": "youtube", "src": "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0"})

    def test_video_url_parsing(self):
        ok = {
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ": ("youtube", "dQw4w9WgXcQ"),
            "https://youtu.be/dQw4w9WgXcQ?t=3": ("youtube", "dQw4w9WgXcQ"),
            "https://www.youtube.com/embed/dQw4w9WgXcQ": ("youtube", "dQw4w9WgXcQ"),
            "https://vimeo.com/123456789": ("vimeo", "123456789"),
        }
        for url, expected in ok.items():
            self.assertEqual(parse_video_url(url), expected, url)
        for url in ("https://evil.com/watch?v=dQw4w9WgXcQ", "javascript:alert(1)", "https://youtube.com/watch", "ftp://youtu.be/dQw4w9WgXcQ"):
            self.assertIsNone(parse_video_url(url), url)

    def test_reorder_and_reset(self):
        order = list(reversed(KEYS))
        self.assertEqual(self.api.put(f"{ADMIN}order/", {"keys": order}, format="json").status_code, 200)
        public = [s["key"] for s in APIClient().get(PUBLIC).json()["sections"]]
        self.assertEqual(public, [k for k in order if k != "video" and k != "coverage"])
        self.assertEqual(self.api.put(f"{ADMIN}order/", {"keys": KEYS[:3]}, format="json").status_code, 400)
        self.put("hero", data={"title": "Cambiado"})
        self.assertEqual(self.api.delete(f"{ADMIN}sections/hero/").status_code, 204)
        hero = next(s for s in self.api.get(ADMIN).json()["sections"] if s["key"] == "hero")
        self.assertFalse(hero["customized"] and hero["data"]["title"] == "Cambiado")

    def test_apply_brand_seeds_landing_without_overwriting_edits(self):
        self.put("hero", data={"title": "Mi título"})
        call_command("apply_brand", "jhon_grand", "--landing", verbosity=0)
        hero = next(s for s in APIClient().get(PUBLIC).json()["sections"] if s["key"] == "hero")
        self.assertEqual(hero["data"]["title"], "Mi título")
        lines = next(s for s in APIClient().get(PUBLIC).json()["sections"] if s["key"] == "lines")
        self.assertEqual(lines["data"]["items"][0]["title"], "Patente")
        call_command("apply_brand", "jhon_grand", "--reset-landing", verbosity=0)
        hero = next(s for s in APIClient().get(PUBLIC).json()["sections"] if s["key"] == "hero")
        self.assertIn("Abasto confiable", hero["data"]["title"])


class MediaCacheTests(TestCase):
    def test_media_is_served_with_long_immutable_cache(self):
        import tempfile
        from pathlib import Path

        from django.test import RequestFactory

        from config.urls import cached_media

        with tempfile.TemporaryDirectory() as root:
            Path(root, "a.webp").write_bytes(b"RIFF")
            res = cached_media(RequestFactory().get("/media/a.webp"), "a.webp", document_root=root)
        self.assertEqual(res["Cache-Control"], "public, max-age=31536000, immutable")
