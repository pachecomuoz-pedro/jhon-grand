import io
import shutil
import tempfile
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.users.models import User
from apps.users.roles import Role
from apps.users.services import create_staff_member, register_customer

from .models import (
    Category,
    InsufficientStock,
    Product,
    ProductImage,
    ProductVariant,
    StockMovement,
)

PUBLIC = "/api/catalogo/"
STAFF = "/api/catalogo/admin/"


def png_file(name="foto.png"):
    buffer = io.BytesIO()
    Image.new("RGB", (10, 10), "blue").save(buffer, "PNG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


def make_category(name="Ropa", parent=None, **kw):
    return Category.objects.create(name=name, parent=parent, **kw)


def make_product(name="Playera", category=None, option_names=None, **kw):
    category = category or Category.objects.get_or_create(name="General")[0]
    return Product.objects.create(
        name=name, category=category, option_names=option_names or [], **kw
    )


def make_variant(product, price="100.00", options=None, stock=0, **kw):
    variant = ProductVariant.objects.create(
        product=product, price=Decimal(price), options=options or {}, **kw
    )
    if stock:
        StockMovement.objects.create(
            variant=variant, quantity=stock, reason=StockMovement.Reason.INITIAL
        )
        variant.refresh_from_db()
    return variant


# --------------------------------------------------------------------------- #
# Modelos
# --------------------------------------------------------------------------- #


class SlugAndCategoryTests(TestCase):
    def test_slug_is_generated_and_unique(self):
        cat = make_category()
        a = make_product("Playera Ñandú", cat)
        b = make_product("Playera Ñandú", cat)
        self.assertEqual(a.slug, "playera-nandu")
        self.assertEqual(b.slug, "playera-nandu-2")

    def test_slug_is_stable_when_renaming(self):
        product = make_product("Playera")
        product.name = "Otro nombre"
        product.save()
        self.assertEqual(Product.objects.get(pk=product.pk).slug, "playera")

    def test_explicit_slug_is_respected(self):
        self.assertEqual(make_product("Algo", slug="mi-slug").slug, "mi-slug")

    def test_descendant_ids(self):
        root = make_category("Raíz")
        child = make_category("Hijo", root)
        grandchild = make_category("Nieto", child)
        other = make_category("Otra")
        self.assertEqual(set(root.descendant_ids()), {root.pk, child.pk, grandchild.pk})
        self.assertEqual(other.descendant_ids(), [other.pk])

    def test_cycle_detection(self):
        a = make_category("A")
        b = make_category("B", a)
        c = make_category("C", b)
        self.assertTrue(a.would_create_cycle(c))
        self.assertTrue(a.would_create_cycle(a))
        self.assertFalse(c.would_create_cycle(a))
        a.parent = c
        with self.assertRaises(ValidationError):
            a.clean()

    def test_category_with_products_cannot_be_deleted(self):
        product = make_product()
        with self.assertRaises(ProtectedError):
            product.category.delete()


class ProductAndVariantTests(TestCase):
    def setUp(self):
        self.product = make_product("Playera", option_names=["Talla", "Color"])

    def variant(self, **kw):
        kw.setdefault("price", Decimal("100"))
        return ProductVariant(product=self.product, **kw)

    def test_options_must_match_the_product_option_names(self):
        for bad in ({"Talla": "M"}, {}, {"Talla": "M", "Color": "Rojo", "Extra": "x"},
                    {"Talla": "M", "Color": ""}, {"Talla": "M", "Color": 5}, ["M"]):
            with self.assertRaises(ValidationError, msg=str(bad)) as ctx:
                self.variant(options=bad).clean()
            self.assertIn("options", ctx.exception.message_dict)
        self.variant(options={"Talla": "M", "Color": "Rojo"}).clean()

    def test_simple_product_requires_empty_options(self):
        simple = make_product("Leche")
        ProductVariant(product=simple, price=1, options={}).clean()
        with self.assertRaises(ValidationError):
            ProductVariant(product=simple, price=1, options={"x": "y"}).clean()

    def test_duplicate_option_combination_is_rejected(self):
        make_variant(self.product, options={"Talla": "M", "Color": "Rojo"})
        with self.assertRaises(ValidationError) as ctx:
            self.variant(options={"Color": "Rojo", "Talla": "M"}).clean()
        self.assertIn("options", ctx.exception.message_dict)
        self.variant(options={"Talla": "G", "Color": "Rojo"}).clean()

    def test_compare_at_price_must_be_higher(self):
        simple = make_product("Leche")
        with self.assertRaises(ValidationError) as ctx:
            ProductVariant(product=simple, price=Decimal("10"), compare_at_price=Decimal("10")).clean()
        self.assertIn("compare_at_price", ctx.exception.message_dict)
        ProductVariant(product=simple, price=Decimal("10"), compare_at_price=Decimal("12")).clean()

    def test_sku_is_normalized_and_generated(self):
        simple = make_product("Leche")
        manual = make_variant(simple, sku="  abc-1 ")
        self.assertEqual(manual.sku, "ABC-1")
        auto1 = make_variant(make_product("Pan"))
        auto2 = make_variant(make_product("Queso"))
        self.assertEqual(auto1.sku, f"V{auto1.pk:06d}")
        self.assertNotEqual(auto1.sku, auto2.sku)

    def test_database_rejects_negative_price(self):
        variant = make_variant(make_product("Leche"))
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ProductVariant.objects.filter(pk=variant.pk).update(price=Decimal("-1"))

    def test_changing_option_names_must_keep_existing_variants_valid(self):
        make_variant(self.product, options={"Talla": "M", "Color": "Rojo"})
        self.product.option_names = ["Talla"]
        with self.assertRaises(ValidationError) as ctx:
            self.product.clean()
        self.assertIn("option_names", ctx.exception.message_dict)

    def test_option_names_and_specs_validation(self):
        self.product.option_names = ["Talla", "talla"]
        with self.assertRaises(ValidationError):
            self.product.clean()
        self.product.option_names = ["Talla"]
        self.product.specs = {"a": {"b": 1}}
        with self.assertRaises(ValidationError) as ctx:
            self.product.clean()
        self.assertIn("specs", ctx.exception.message_dict)
        self.product.specs = {"Material": "Algodón", "Garantía": 1}
        self.product.variants.all().delete()
        self.product.clean()

    def test_label_and_in_stock(self):
        v = make_variant(self.product, options={"Talla": "M", "Color": "Rojo"})
        self.assertEqual(v.label, "M / Rojo")
        self.assertFalse(v.in_stock)
        v.track_inventory = False
        self.assertTrue(v.in_stock)
        self.assertEqual(make_variant(make_product("Leche")).label, "Única")

    def test_image_variant_must_belong_to_the_same_product(self):
        other = make_variant(make_product("Otro"))
        with self.assertRaises(ValidationError):
            ProductImage(product=self.product, variant=other, image="x.png").clean()


class StockTests(TestCase):
    def setUp(self):
        self.variant = make_variant(make_product("Leche"))

    def move(self, quantity, reason=StockMovement.Reason.ADJUSTMENT):
        return StockMovement.objects.create(
            variant=self.variant, quantity=quantity, reason=reason
        )

    def test_movements_update_stock_and_keep_history(self):
        first = self.move(10, StockMovement.Reason.PURCHASE)
        second = self.move(-3, StockMovement.Reason.SALE)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 7)
        self.assertEqual((first.stock_after, second.stock_after), (10, 7))
        self.assertEqual(self.variant.movements.count(), 2)

    def test_cannot_go_below_zero(self):
        self.move(2)
        with self.assertRaises(InsufficientStock):
            self.move(-3)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 2)
        self.assertEqual(self.variant.movements.count(), 1)

    def test_clean_reports_insufficient_stock(self):
        self.move(2)
        self.variant.refresh_from_db()
        with self.assertRaises(ValidationError) as ctx:
            StockMovement(variant=self.variant, quantity=-3).clean()
        self.assertIn("quantity", ctx.exception.message_dict)

    def test_movements_are_immutable(self):
        movement = self.move(5)
        movement.quantity = 99
        with self.assertRaises(ValueError):
            movement.save()
        with self.assertRaises(ValueError):
            movement.delete()

    def test_zero_quantity_is_rejected_by_database(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                self.move(0)

    def test_database_rejects_negative_stock(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ProductVariant.objects.filter(pk=self.variant.pk).update(stock=-1)

    def test_variant_with_history_cannot_be_deleted(self):
        self.move(1)
        with self.assertRaises(ProtectedError):
            self.variant.delete()


# --------------------------------------------------------------------------- #
# API pública
# --------------------------------------------------------------------------- #


class PublicApiTests(TestCase):
    def results(self, query=""):
        response = self.client.get(f"{PUBLIC}products/{query}")
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()["results"]

    def slugs(self, query=""):
        return [r["slug"] for r in self.results(query)]

    def test_only_sellable_products_are_listed(self):
        cat = make_category()
        make_variant(make_product("Visible", cat))
        make_variant(make_product("Inactivo", cat, is_active=False))
        make_product("Sin variantes", cat)
        make_variant(make_product("Variante apagada", cat), is_active=False)
        hidden = make_category("Oculta", is_active=False)
        make_variant(make_product("En categoria oculta", hidden))
        self.assertEqual(self.slugs(), ["visible"])

    def test_prices_and_stock_flags(self):
        cat = make_category()
        multi = make_product("Playera", cat, option_names=["Talla"])
        make_variant(multi, "100.00", {"Talla": "S"})
        make_variant(multi, "150.00", {"Talla": "M"})
        make_variant(make_product("Agotado", cat), stock=0)
        make_variant(make_product("Sin control", cat), track_inventory=False)
        make_variant(make_product("Con existencias", cat), stock=3)

        by_slug = {r["slug"]: r for r in self.results()}
        self.assertEqual(by_slug["playera"]["min_price"], "100.00")
        self.assertEqual(by_slug["playera"]["max_price"], "150.00")
        self.assertFalse(by_slug["agotado"]["in_stock"])
        self.assertTrue(by_slug["sin-control"]["in_stock"])
        self.assertTrue(by_slug["con-existencias"]["in_stock"])

    def test_main_image_is_an_absolute_url(self):
        product = make_product("Playera")
        make_variant(product)
        ProductImage.objects.create(product=product, image="catalogo/productos/a.png")
        image = self.results()[0]["image"]
        self.assertTrue(image.startswith("http://testserver/"))
        self.assertTrue(image.endswith("catalogo/productos/a.png"))

    def test_category_filter_includes_subcategories(self):
        root = make_category("Ropa")
        child = make_category("Playeras", root)
        other = make_category("Tecnología")
        make_variant(make_product("En raíz", root))
        make_variant(make_product("En hijo", child))
        make_variant(make_product("En otra", other))
        self.assertEqual(set(self.slugs("?category=ropa")), {"en-raiz", "en-hijo"})
        self.assertEqual(self.slugs("?category=playeras"), ["en-hijo"])
        self.assertEqual(self.slugs("?category=no-existe"), [])

    def test_search_price_and_featured_filters(self):
        make_variant(make_product("Playera roja", brand="Nike"), "100.00")
        make_variant(make_product("Zapato", brand="Adidas", is_featured=True), "300.00")
        self.assertEqual(self.slugs("?search=nike"), ["playera-roja"])
        self.assertEqual(self.slugs("?min_price=200"), ["zapato"])
        self.assertEqual(self.slugs("?max_price=200"), ["playera-roja"])
        self.assertEqual(self.slugs("?featured=1"), ["zapato"])
        self.assertEqual(self.client.get(f"{PUBLIC}products/?min_price=abc").status_code, 400)

    def test_ordering(self):
        make_variant(make_product("A"), "300.00")
        make_variant(make_product("B"), "100.00")
        make_variant(make_product("C"), "200.00")
        self.assertEqual(self.slugs(), ["a", "b", "c"])
        self.assertEqual(self.slugs("?ordering=price"), ["b", "c", "a"])
        self.assertEqual(self.slugs("?ordering=-price"), ["a", "c", "b"])

    def test_detail_shows_only_active_variants(self):
        product = make_product("Playera", option_names=["Talla"], specs={"Material": "Algodón"})
        make_variant(product, options={"Talla": "S"})
        make_variant(product, options={"Talla": "M"}, is_active=False)
        data = self.client.get(f"{PUBLIC}products/playera/").json()
        self.assertEqual(len(data["variants"]), 1)
        self.assertEqual(data["variants"][0]["options"], {"Talla": "S"})
        self.assertEqual(data["specs"], {"Material": "Algodón"})
        self.assertEqual(data["option_names"], ["Talla"])
        self.assertNotIn("stock", data["variants"][0])

    def test_inactive_product_detail_is_404(self):
        make_variant(make_product("Oculto", is_active=False))
        self.assertEqual(self.client.get(f"{PUBLIC}products/oculto/").status_code, 404)

    def test_categories_list(self):
        root = make_category("Ropa")
        make_category("Playeras", root)
        make_category("Oculta", is_active=False)
        names = lambda q="": [c["name"] for c in self.client.get(f"{PUBLIC}categories/{q}").json()]
        self.assertEqual(set(names()), {"Ropa", "Playeras"})
        self.assertEqual(names("?parent=root"), ["Ropa"])
        self.assertEqual(names("?parent=ropa"), ["Playeras"])


# --------------------------------------------------------------------------- #
# API del personal
# --------------------------------------------------------------------------- #


class StaffApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("create_roles", verbosity=0)
        cls.catalog = create_staff_member(
            email="catalogo@example.com", password="x", role=Role.CATALOG_MANAGER
        )
        cls.orders = create_staff_member(
            email="pedidos@example.com", password="x", role=Role.ORDER_MANAGER
        )
        cls.customer = register_customer(email="cliente@example.com", password="x")
        cls.category = make_category("Ropa")

    def api(self, user=None):
        client = APIClient()
        if user is not None:
            client.force_authenticate(user)
        return client

    def product_payload(self, **overrides):
        payload = {
            "name": "Playera",
            "category": self.category.id,
            "option_names": ["Talla"],
            "variants": [
                {"options": {"Talla": "M"}, "price": "199.00", "initial_stock": 10},
                {"options": {"Talla": "G"}, "price": "199.00"},
            ],
        }
        payload.update(overrides)
        return payload

    def test_anonymous_and_customers_are_rejected(self):
        self.assertIn(self.api().get(f"{STAFF}products/").status_code, (401, 403))
        self.assertEqual(self.api(self.customer).get(f"{STAFF}products/").status_code, 403)

    def test_catalog_manager_creates_product_with_variants_and_initial_stock(self):
        response = self.api(self.catalog).post(
            f"{STAFF}products/", self.product_payload(), format="json"
        )
        self.assertEqual(response.status_code, 201, response.content)
        data = response.json()
        self.assertEqual(data["slug"], "playera")
        self.assertEqual([v["stock"] for v in data["variants"]], [10, 0])

        movement = StockMovement.objects.get(variant_id=data["variants"][0]["id"])
        self.assertEqual(movement.reason, StockMovement.Reason.INITIAL)
        self.assertEqual(movement.created_by, self.catalog)

    def test_product_creation_validations(self):
        api = self.api(self.catalog)
        cases = {
            "sin variantes": self.product_payload(variants=[]),
            "opciones que no coinciden": self.product_payload(
                variants=[{"options": {"Color": "Rojo"}, "price": "10.00"}]),
            "opciones repetidas": self.product_payload(variants=[
                {"options": {"Talla": "M"}, "price": "10.00"},
                {"options": {"Talla": "M"}, "price": "12.00"}]),
            "sku repetido": self.product_payload(variants=[
                {"options": {"Talla": "M"}, "price": "10.00", "sku": "x1"},
                {"options": {"Talla": "G"}, "price": "10.00", "sku": "X1"}]),
            "precio tachado menor": self.product_payload(variants=[
                {"options": {"Talla": "M"}, "price": "10.00", "compare_at_price": "5.00"}]),
        }
        for label, payload in cases.items():
            response = api.post(f"{STAFF}products/", payload, format="json")
            self.assertEqual(response.status_code, 400, f"{label}: {response.content}")
        self.assertEqual(Product.objects.count(), 0)

    def test_update_keeps_slug_and_refuses_nested_variants(self):
        product = make_product("Playera", self.category)
        api = self.api(self.catalog)
        response = api.patch(f"{STAFF}products/{product.id}/", {"name": "Nuevo nombre"}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["slug"], "playera")
        response = api.patch(f"{STAFF}products/{product.id}/", {"variants": []}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_variant_endpoints(self):
        product = make_product("Leche", self.category)
        api = self.api(self.catalog)
        response = api.post(
            f"{STAFF}variants/",
            {"product": product.id, "sku": "leche-1", "price": "25.50", "initial_stock": 8},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        data = response.json()
        self.assertEqual((data["sku"], data["stock"]), ("LECHE-1", 8))

        duplicate = api.post(
            f"{STAFF}variants/", {"product": product.id, "sku": "LECHE-1", "price": "1.00"}, format="json"
        )
        self.assertEqual(duplicate.status_code, 400)

        patched = api.patch(f"{STAFF}variants/{data['id']}/", {"price": "30.00"}, format="json")
        self.assertEqual(patched.status_code, 200, patched.content)
        self.assertEqual(patched.json()["price"], "30.00")

        other = make_product("Pan", self.category)
        moved = api.patch(f"{STAFF}variants/{data['id']}/", {"product": other.id}, format="json")
        self.assertEqual(moved.status_code, 400)

    def test_stock_cannot_be_edited_directly(self):
        variant = make_variant(make_product("Leche", self.category), stock=3)
        response = self.api(self.catalog).patch(
            f"{STAFF}variants/{variant.id}/", {"stock": 999}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 3)

    def test_order_manager_reads_catalog_and_registers_stock_but_cannot_edit(self):
        variant = make_variant(make_product("Leche", self.category), stock=5)
        api = self.api(self.orders)
        self.assertEqual(api.get(f"{STAFF}products/").status_code, 200)
        self.assertEqual(
            api.post(f"{STAFF}products/", self.product_payload(), format="json").status_code, 403
        )
        self.assertEqual(
            api.patch(f"{STAFF}variants/{variant.id}/", {"price": "1.00"}, format="json").status_code, 403
        )

        ok = api.post(
            f"{STAFF}stock-movements/",
            {"variant": variant.id, "quantity": 2, "reason": "return"},
            format="json",
        )
        self.assertEqual(ok.status_code, 201, ok.content)
        self.assertEqual((ok.json()["stock_after"], ok.json()["created_by"]), (7, self.orders.id))

        too_much = api.post(
            f"{STAFF}stock-movements/",
            {"variant": variant.id, "quantity": -99, "reason": "adjustment"},
            format="json",
        )
        self.assertEqual(too_much.status_code, 400)
        self.assertIn("quantity", too_much.json())
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 7)

    def test_stock_movements_are_read_and_create_only(self):
        variant = make_variant(make_product("Leche", self.category), stock=1)
        movement = variant.movements.get()
        root = User.objects.create_superuser("root@example.com", "Secreta-123")
        api = self.api(root)
        self.assertEqual(api.get(f"{STAFF}stock-movements/?variant={variant.id}").json()["count"], 1)
        self.assertEqual(api.put(f"{STAFF}stock-movements/{movement.id}/", {}, format="json").status_code, 405)
        self.assertEqual(api.delete(f"{STAFF}stock-movements/{movement.id}/").status_code, 405)

    def test_category_rules(self):
        api = self.api(self.catalog)
        child = make_category("Playeras", self.category)
        cycle = api.patch(f"{STAFF}categories/{self.category.id}/", {"parent": child.id}, format="json")
        self.assertEqual(cycle.status_code, 400)

        make_product("Playera", child)
        blocked = api.delete(f"{STAFF}categories/{child.id}/")
        self.assertEqual(blocked.status_code, 400)
        self.assertTrue(Category.objects.filter(pk=child.pk).exists())

        empty = make_category("Vacía")
        self.assertEqual(api.delete(f"{STAFF}categories/{empty.id}/").status_code, 204)

    def test_variant_with_history_is_not_deleted(self):
        variant = make_variant(make_product("Leche", self.category), stock=1)
        response = self.api(self.catalog).delete(f"{STAFF}variants/{variant.id}/")
        self.assertEqual(response.status_code, 400)
        self.assertTrue(ProductVariant.objects.filter(pk=variant.pk).exists())

    def test_image_upload(self):
        media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        product = make_product("Playera", self.category)
        other_variant = make_variant(make_product("Otro", self.category))
        api = self.api(self.catalog)
        with override_settings(MEDIA_ROOT=media):
            ok = api.post(
                f"{STAFF}images/",
                {"product": product.id, "image": png_file(), "alt_text": "Frente"},
                format="multipart",
            )
            self.assertEqual(ok.status_code, 201, ok.content)
            self.assertIn("catalogo/productos/", ok.json()["image"])

            wrong = api.post(
                f"{STAFF}images/",
                {"product": product.id, "variant": other_variant.id, "image": png_file()},
                format="multipart",
            )
            self.assertEqual(wrong.status_code, 400)
        self.assertEqual(product.images.count(), 1)


class CatalogAdminTests(TestCase):
    def test_stock_movement_through_the_admin(self):
        root = User.objects.create_superuser("root@example.com", "Secreta-123")
        self.client.force_login(root)
        variant = make_variant(make_product("Leche"), stock=2)

        for url in ("/admin/catalogo/product/", "/admin/catalogo/product/add/",
                    "/admin/catalogo/category/", "/admin/catalogo/stockmovement/add/"):
            self.assertEqual(self.client.get(url).status_code, 200, url)

        data = {"variant": variant.id, "quantity": 4, "reason": "purchase", "note": ""}
        response = self.client.post("/admin/catalogo/stockmovement/add/", data)
        self.assertEqual(response.status_code, 302)
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 6)
        self.assertEqual(variant.movements.first().created_by, root)

        data["quantity"] = -99
        response = self.client.post("/admin/catalogo/stockmovement/add/", data)
        self.assertEqual(response.status_code, 200)  # vuelve al formulario con el error
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 6)


class SetOptionsTests(TestCase):
    """POST admin/products/<id>/set-options/: ejes y opciones de las variantes cambian juntos."""

    @classmethod
    def setUpTestData(cls):
        call_command("create_roles", verbosity=0)
        cls.catalog = create_staff_member(email="cat2@example.com", password="x", role=Role.CATALOG_MANAGER)
        cls.orders = create_staff_member(email="ped2@example.com", password="x", role=Role.ORDER_MANAGER)
        cls.product = make_product("Playera", option_names=["Talla"])
        cls.m = make_variant(cls.product, options={"Talla": "M"})
        cls.g = make_variant(cls.product, options={"Talla": "G"})
        cls.url = f"{STAFF}products/{cls.product.pk}/set-options/"

    def call(self, user, payload):
        client = APIClient()
        client.force_authenticate(user)
        return client.post(self.url, payload, format="json")

    def payload(self, **overrides):
        data = {
            "option_names": ["Talla", "Color"],
            "variants": [
                {"id": self.m.id, "options": {"Talla": "M", "Color": "Rojo"}},
                {"id": self.g.id, "options": {"Talla": "G", "Color": "Rojo"}},
            ],
        }
        data.update(overrides)
        return data

    def test_adds_an_option_axis_to_an_existing_product(self):
        response = self.call(self.catalog, self.payload())
        self.assertEqual(response.status_code, 200, response.content)
        self.product.refresh_from_db()
        self.m.refresh_from_db()
        self.assertEqual(self.product.option_names, ["Talla", "Color"])
        self.assertEqual(self.m.options, {"Talla": "M", "Color": "Rojo"})
        self.assertEqual(response.json()["option_names"], ["Talla", "Color"])

    def test_all_variants_must_be_sent(self):
        payload = self.payload(variants=[{"id": self.m.id, "options": {"Talla": "M", "Color": "Rojo"}}])
        self.assertEqual(self.call(self.catalog, payload).status_code, 400)

    def test_invalid_options_change_nothing(self):
        for payload in (
            self.payload(variants=[
                {"id": self.m.id, "options": {"Talla": "M"}},
                {"id": self.g.id, "options": {"Talla": "G", "Color": "Rojo"}}]),
            self.payload(variants=[
                {"id": self.m.id, "options": {"Talla": "M", "Color": "Rojo"}},
                {"id": self.g.id, "options": {"Talla": "M", "Color": "Rojo"}}]),
            self.payload(option_names=["Talla", "talla"]),
        ):
            self.assertEqual(self.call(self.catalog, payload).status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual(self.product.option_names, ["Talla"])

    def test_requires_catalog_write_permission(self):
        self.assertEqual(self.call(self.orders, self.payload()).status_code, 403)


class CategoryActiveImageTests(TestCase):
    def test_public_api_exposes_both_images(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        png = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
               b"\x00\x00\x00\rIDATx\x9cc\xf8\xff\xff?\x00\x05\xfe\x02\xfe\xa7\x9a\x9e\x9c\x00\x00\x00\x00IEND\xaeB`\x82")
        cat = make_category("Cardiología")
        cat.image_active.save("a.png", SimpleUploadedFile("a.png", png, content_type="image/png"))
        data = self.client.get("/api/catalogo/categories/", {"parent": "root"}).json()
        self.assertTrue(data[0]["image_active"].endswith(".png"))
        self.assertIsNone(data[0]["image"])


class ActiveSubstanceTests(TestCase):
    def setUp(self):
        self.cat = make_category("Medicamentos")
        self.a = make_product("Mevedim", category=self.cat, active_substance="Diosmina")
        self.b = make_product("Daflon", category=self.cat, active_substance="  diosmina ")
        self.c = make_product("Otro", category=self.cat, active_substance="Paracetamol")
        self.d = make_product("Sin sustancia", category=self.cat)
        for prod in (self.a, self.b, self.c, self.d):
            make_variant(prod)

    def names(self, **params):
        data = self.client.get("/api/catalogo/products/", params).json()
        return sorted(p["name"] for p in data["results"])

    def test_search_finds_by_active_substance(self):
        self.assertEqual(self.names(search="diosm"), ["Daflon", "Mevedim"])

    def test_related_same_substance_excluding_itself(self):
        self.assertEqual(self.names(related_to=self.a.slug), ["Daflon"])

    def test_related_empty_without_substance(self):
        self.assertEqual(self.names(related_to=self.d.slug), [])

    def test_detail_exposes_substance_normalized(self):
        data = self.client.get(f"/api/catalogo/products/{self.b.slug}/").json()
        self.assertEqual(data["active_substance"], "diosmina")


class FuzzySearchTests(TestCase):
    def setUp(self):
        from . import search

        search.invalidate()
        cat = make_category("Medicamentos")
        for name, sub in [("Aspirina 500 mg", "Ácido acetilsalicílico"), ("Paracetamol 1 g", "Paracetamol"), ("Ibuprofeno", "Ibuprofeno")]:
            make_variant(make_product(name, category=cat, active_substance=sub))

    def names(self, text, path="/api/catalogo/products/"):
        key = "search" if path.endswith("products/") else "q"
        data = self.client.get(path, {key: text}).json()
        results = data["results"] if isinstance(data, dict) else data
        return [r["name"] for r in results]

    def test_typo_in_search(self):
        self.assertEqual(self.names("aspiiir"), ["Aspirina 500 mg"])
        self.assertEqual(self.names("paracetamoll"), ["Paracetamol 1 g"])

    def test_accents_and_case(self):
        self.assertEqual(self.names("ACIDO acetilsalicilico"), ["Aspirina 500 mg"])

    def test_nonsense_returns_nothing(self):
        self.assertEqual(self.names("zzzzzzzz"), [])

    def test_suggest_prefix_and_typo(self):
        url = "/api/catalogo/products/suggest/"
        self.assertEqual(self.names("aspir", url), ["Aspirina 500 mg"])
        self.assertEqual(self.names("ibuprofen", url), ["Ibuprofeno"])
        self.assertEqual(self.names("ibuprfeno", url), ["Ibuprofeno"])
        self.assertEqual(self.names("a", url), [])

    def test_suggest_ignores_inactive(self):
        from . import search

        Product.objects.filter(name__startswith="Aspirina").update(is_active=False)
        search.invalidate()
        self.assertEqual(self.names("aspirina", "/api/catalogo/products/suggest/"), [])


class PharmaFieldsTests(TestCase):
    def setUp(self):
        cat = make_category("Medicamentos")
        self.p = make_product("Insulina", category=cat, laboratory=" Lab  Norte ", cold_chain=True, option_names=["Concentración"])
        self.v1 = make_variant(
            self.p, price="690", options={"Concentración": "750 mg"}, barcode=" 750 123 456 ",
            vat_rate="0", max_public_price="995", units_per_case=10, description="Caja con 150 mL.",
        )
        self.v2 = make_variant(
            self.p, price="900", options={"Concentración": "500 mg"}, barcode="750999",
            vat_rate="16", max_public_price="1200.50", units_per_case=6, description="Caja con 100 mL.",
        )

    def test_each_variant_has_its_own_data(self):
        d = self.client.get(f"/api/catalogo/products/{self.p.slug}/").json()
        self.assertEqual(d["laboratory"], "Lab Norte")
        self.assertTrue(d["cold_chain"])
        self.assertNotIn("barcode", d)
        by = {v["options"]["Concentración"]: v for v in d["variants"]}
        a, b = by["750 mg"], by["500 mg"]
        self.assertEqual((a["barcode"], a["vat_rate"], a["max_public_price"], a["units_per_case"], a["description"]),
                         ("750123456", "0.00", "995.00", 10, "Caja con 150 mL."))
        self.assertEqual((b["barcode"], b["vat_rate"], b["max_public_price"], b["units_per_case"], b["description"]),
                         ("750999", "16.00", "1200.50", 6, "Caja con 100 mL."))
        self.assertEqual(d["description"], "Caja con 150 mL.")  # para SEO: la primera con texto
        lst = self.client.get("/api/catalogo/products/").json()["results"][0]
        self.assertTrue(lst["cold_chain"])

    def test_search_by_barcode_and_laboratory(self):
        for text in ("750123456", "750999", "lab norte"):
            data = self.client.get("/api/catalogo/products/", {"search": text}).json()
            self.assertEqual(data["count"], 1, text)

    def test_vat_range_validated(self):
        from django.core.exceptions import ValidationError

        self.v1.vat_rate = 150
        with self.assertRaises(ValidationError):
            self.v1.full_clean()

    def test_admin_api_saves_per_variant_fields(self):
        from django.contrib.auth import get_user_model

        admin = get_user_model().objects.create_superuser("root@example.com", "Secreta-123")
        self.client.force_login(admin)
        r = self.client.patch(
            f"/api/catalogo/admin/variants/{self.v2.pk}/",
            {"vat_rate": "8", "units_per_case": 3, "description": "Nueva", "barcode": "123 4"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.v1.refresh_from_db(); self.v2.refresh_from_db()
        self.assertEqual((self.v2.vat_rate, self.v2.units_per_case, self.v2.description, self.v2.barcode), (8, 3, "Nueva", "1234"))
        self.assertEqual((self.v1.units_per_case, self.v1.description), (10, "Caja con 150 mL."))


class SuggestVariantsTests(TestCase):
    URL = "/api/catalogo/products/suggest/"

    def setUp(self):
        from . import search

        search.invalidate()
        cat = make_category("Medicamentos")
        self.actron = make_product("Actron", category=cat, active_substance="Ibuprofeno", option_names=["Concentración", "Presentación"])
        self.v = {}
        for conc, pres, price in [("400 mg", "10 cápsulas", "50"), ("400 mg", "30 cápsulas", "120"), ("600 mg", "10 cápsulas", "80")]:
            self.v[(conc, pres)] = make_variant(self.actron, price=price, options={"Concentración": conc, "Presentación": pres})
        self.simple = make_product("Actifed", category=cat)
        make_variant(self.simple, price="30")

    def rows(self, q):
        return self.client.get(self.URL, {"q": q}).json()

    def test_each_variant_is_an_option(self):
        rows = [r for r in self.rows("actron") if r["slug"] == self.actron.slug]
        self.assertEqual([r["variant_label"] for r in rows], ["400 mg 10 cápsulas", "400 mg 30 cápsulas", "600 mg 10 cápsulas"])
        self.assertEqual({r["variant_id"] for r in rows}, {v.pk for v in self.v.values()})
        self.assertEqual([r["price"] for r in rows], ["50.00", "120.00", "80.00"])

    def test_typing_the_variant_narrows_the_list(self):
        rows = self.rows("actron 400")
        self.assertEqual([r["variant_label"] for r in rows], ["400 mg 10 cápsulas", "400 mg 30 cápsulas"])
        rows = self.rows("actron 600")
        self.assertEqual([r["variant_label"] for r in rows], ["600 mg 10 cápsulas"])

    def test_product_without_options_appears_once_without_variant(self):
        rows = [r for r in self.rows("actifed")]
        self.assertEqual(len(rows), 1)
        self.assertIsNone(rows[0]["variant_id"])
        self.assertEqual(rows[0]["variant_label"], "")

    def test_inactive_variant_not_suggested(self):
        self.v[("600 mg", "10 cápsulas")].__class__.objects.filter(pk=self.v[("600 mg", "10 cápsulas")].pk).update(is_active=False)
        labels = [r["variant_label"] for r in self.rows("actron")]
        self.assertNotIn("600 mg 10 cápsulas", labels)


class VariantCardsTests(TestCase):
    """/products/variant-cards/: una tarjeta por variante en la página de búsqueda."""

    URL = "/api/catalogo/products/variant-cards/"

    def setUp(self):
        SuggestVariantsTests.setUp(self)

    def rows(self, q):
        return self.client.get(self.URL, {"search": q}).json()["results"]

    def test_each_variant_is_a_card_with_its_own_price(self):
        rows = [r for r in self.rows("actron") if r["slug"] == self.actron.slug]
        self.assertEqual([r["variant_label"] for r in rows], ["400 mg 10 cápsulas", "400 mg 30 cápsulas", "600 mg 10 cápsulas"])
        self.assertEqual([(r["min_price"], r["max_price"]) for r in rows], [("50.00", "50.00"), ("120.00", "120.00"), ("80.00", "80.00")])

    def test_count_reflects_cards(self):
        data = self.client.get(self.URL, {"search": "actron"}).json()
        self.assertEqual(data["count"], 3)

    def test_product_without_options_is_one_plain_card(self):
        rows = self.rows("actifed")
        self.assertEqual([(r["name"], r["variant_id"]) for r in rows], [("Actifed", None)])

    def test_typing_the_variant_narrows(self):
        self.assertEqual([r["variant_label"] for r in self.rows("actron 600")], ["600 mg 10 cápsulas"])

    def test_price_filter_and_ordering_apply_per_variant(self):
        data = self.client.get(self.URL, {"search": "actron", "min_price": "60", "ordering": "-price"}).json()
        self.assertEqual([r["min_price"] for r in data["results"]], ["120.00", "80.00"])
        data = self.client.get(self.URL, {"search": "actron", "max_price": "60"}).json()
        self.assertEqual([r["min_price"] for r in data["results"]], ["50.00"])

    def test_listing_without_search_expands_all(self):
        data = self.client.get(self.URL).json()
        self.assertEqual(data["count"], 4)  # 3 variantes de Actron + Actifed
