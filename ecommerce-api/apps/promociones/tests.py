from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalogo.tests import make_product, make_variant
from apps.pedidos import services
from apps.pedidos.models import Order
from apps.pedidos.services import OrderError
from apps.pedidos.tests import F, M, OrdersBase, S
from apps.promociones import services as promos
from apps.promociones.models import Promotion
from apps.users.models import User
from apps.users.roles import Role
from apps.users.services import create_staff_member

P = Promotion


def coupon(code="HOLA10", pct="10", **kw):
    return P.objects.create(
        name=f"Cupón {code}", kind=P.Kind.COUPON, code=code,
        discount_type=P.DiscountType.PERCENT, value=Decimal(pct), **kw,
    )


def automatic(name="Auto", pct="5", **kw):
    return P.objects.create(
        name=name, kind=P.Kind.AUTOMATIC, discount_type=P.DiscountType.PERCENT, value=Decimal(pct), **kw
    )


class PromoBase(OrdersBase):
    def setUp(self):
        super().setUp()
        self.config.enable_coupons = True
        self.config.save()
        self.gift = make_variant(make_product("Llavero"), "20.00", stock=3)

    def cart(self, items=None):
        for variant, qty in items or [(self.milk, 2)]:
            services.add_to_cart(self.customer, variant, qty)
        return services.get_cart(self.customer)


class EvaluationTests(PromoBase):
    def test_best_single_discount_wins_without_stacking(self):
        automatic("5%", "5", max_discount=Decimal("1000"))
        automatic("15%", "15", max_discount=Decimal("1000"))
        coupon("X10", "10")
        cart = self.cart([(self.milk, 4)])  # 100.00
        cart.coupon_code = "X10"
        res = services.cart_evaluation(cart, self.customer)
        self.assertEqual(res.applied.promotion.name, "15%")
        self.assertEqual(res.applied.amount, Decimal("15.00"))
        self.assertIn("más descuento", res.coupon_error)

    def test_coupon_wins_when_it_discounts_more_or_ties(self):
        automatic("10%", "10")
        coupon("X10", "10")
        cart = self.cart([(self.milk, 4)])
        cart.coupon_code = "x10"
        res = services.cart_evaluation(cart, self.customer)
        self.assertEqual(res.applied.promotion.kind, P.Kind.COUPON)
        self.assertEqual(res.coupon_error, "")

    def test_fixed_discount_never_exceeds_subtotal_and_percent_cap(self):
        P.objects.create(name="Fijo", kind=P.Kind.AUTOMATIC, discount_type="fixed", value=Decimal("500"))
        res = promos.evaluate([(self.milk, 1)], self.customer)
        self.assertEqual(res.applied.amount, Decimal("25.00"))
        P.objects.all().delete()
        automatic("50%", "50", max_discount=Decimal("10"))
        res = promos.evaluate([(self.milk, 4)], self.customer)
        self.assertEqual(res.applied.amount, Decimal("10.00"))

    def test_validity_min_and_limits(self):
        now = timezone.now()
        coupon("PASADO", ends_at=now - timedelta(days=1))
        coupon("FUTURO", starts_at=now + timedelta(days=1))
        coupon("MIN", min_subtotal=Decimal("500"))
        coupon("OFF").__class__.objects.filter(code="OFF").update(is_active=False)
        for code, text in [("PASADO", "venció"), ("FUTURO", "vigente"), ("MIN", "desde $500"),
                           ("OFF", "no está disponible"), ("NOEXISTE", "no existe")]:
            res = promos.evaluate([(self.milk, 2)], self.customer, code)
            self.assertIsNone(res.applied, code)
            self.assertIn(text, res.coupon_error, code)

    def test_gift_promo_requires_quantity_and_stock(self):
        P.objects.create(name="3 y regalo", kind=P.Kind.GIFT, buy_quantity=3, gift_variant=self.gift)
        self.assertIsNone(promos.evaluate([(self.milk, 2)], self.customer).applied)
        res = promos.evaluate([(self.milk, 2), (self.bread, 1)], self.customer)
        self.assertEqual(res.applied.gift_variant, self.gift)
        self.gift.stock  # sin existencias: no se ofrece
        from apps.catalogo.models import StockMovement
        StockMovement.objects.create(variant=self.gift, quantity=-3, reason="adjustment", note="x")
        self.assertIsNone(promos.evaluate([(self.milk, 3)], self.customer).applied)

    def test_gift_competes_by_value(self):
        P.objects.create(name="3 y regalo", kind=P.Kind.GIFT, buy_quantity=3, gift_variant=self.gift)  # vale 20
        automatic("50%", "50", max_discount=Decimal("1000"))  # sobre 75 = 37.50
        res = promos.evaluate([(self.milk, 3)], self.customer)
        self.assertEqual(res.applied.promotion.name, "50%")
        P.objects.filter(name="50%").update(value=Decimal("10"))  # 7.50 < 20
        res = promos.evaluate([(self.milk, 3)], self.customer)
        self.assertEqual(res.applied.promotion.kind, P.Kind.GIFT)


class CheckoutTests(PromoBase):
    def test_coupon_discount_in_order_and_total(self):
        coupon("X10", "10")
        self.cart([(self.milk, 4)])
        services.apply_coupon(self.customer, " x10 ")
        order = services.create_order(
            self.customer, fulfillment=F.PICKUP, payment_method=M.CASH
        )
        self.assertEqual(order.subtotal, Decimal("100.00"))
        self.assertEqual(order.discount_amount, Decimal("10.00"))
        self.assertEqual(order.total, Decimal("90.00"))
        self.assertEqual(order.discount_code, "X10")
        self.assertEqual(services.get_cart(self.customer).coupon_code, "")

    def test_price_discount_saved_in_order_with_coupon_on_top(self):
        automatic("10% todo", "10")
        coupon("X10", "10")
        self.cart([(self.milk, 4)])  # 100.00 -> 90.00 por precio -> cupón 10% de 90 = 9.00
        services.apply_coupon(self.customer, "X10")
        order = services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CASH)
        self.assertEqual(order.price_discount_amount, Decimal("10.00"))
        self.assertEqual(order.price_discount_name, "10% todo")
        self.assertEqual(order.discount_amount, Decimal("19.00"))
        self.assertEqual(order.total, Decimal("81.00"))
        self.assertEqual(order.discount_name, "Cupón X10")

    def test_disabled_module_ignores_promotions(self):
        automatic("10%", "10")
        self.config.enable_coupons = False
        self.config.save()
        order = self.place()
        self.assertEqual(order.discount_amount, Decimal("0.00"))
        with self.assertRaises(OrderError):
            services.apply_coupon(self.customer, "X")

    def test_gift_added_free_and_deducts_stock(self):
        P.objects.create(name="3 y regalo", kind=P.Kind.GIFT, buy_quantity=3, gift_variant=self.gift)
        order = self.place(items=[(self.milk, 3)], fulfillment=F.PICKUP)
        gift_item = order.items.get(is_gift=True)
        self.assertEqual(gift_item.line_total, Decimal("0.00"))
        self.assertEqual(order.total, Decimal("75.00"))
        self.assertEqual(self.stock(self.gift), 2)

    def test_cancel_returns_gift_stock_and_releases_coupon(self):
        P.objects.create(name="3 y regalo", kind=P.Kind.GIFT, buy_quantity=3, gift_variant=self.gift)
        order = self.place(items=[(self.milk, 3)], fulfillment=F.PICKUP)
        services.change_status(order, S.CANCELLED, by=self.customer)
        self.assertEqual(self.stock(self.gift), 3)
        self.assertEqual(promos.redemptions(order.promotion), 0)

    def test_usage_limits_count_only_non_cancelled_orders(self):
        c = coupon("UNO", "10", max_redemptions=1)
        order = self.place(items=[(self.milk, 2)], fulfillment=F.PICKUP)  # sin cupón
        services.add_to_cart(self.customer, self.milk, 2)
        services.apply_coupon(self.customer, "UNO")
        first = services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CASH)
        self.assertEqual(first.promotion, c)
        services.add_to_cart(self.customer, self.milk, 2)
        with self.assertRaises(OrderError):
            services.apply_coupon(self.customer, "UNO")
        services.change_status(first, S.CANCELLED, by=self.customer)
        services.apply_coupon(self.customer, "UNO")  # el uso se liberó
        del order

    def test_per_customer_limit(self):
        coupon("UNAVEZ", "10", max_per_customer=1)
        services.add_to_cart(self.customer, self.milk, 2)
        services.apply_coupon(self.customer, "UNAVEZ")
        services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CASH)
        services.add_to_cart(self.customer, self.milk, 2)
        with self.assertRaises(OrderError) as ctx:
            services.apply_coupon(self.customer, "UNAVEZ")
        self.assertIn("máximo de veces", ctx.exception.messages[0])

    def test_coupon_expired_between_cart_and_checkout_blocks_order(self):
        coupon("X10", "10")
        self.cart()
        services.apply_coupon(self.customer, "X10")
        P.objects.update(is_active=False)
        with self.assertRaises(OrderError):
            services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CASH)
        self.assertEqual(Order.objects.count(), 0)


class CartApiTests(PromoBase):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.client.force_authenticate(self.customer)

    def test_cart_shows_discount_and_coupon_error(self):
        automatic("10%", "10")  # descuento de precio: siempre aplica
        self.cart([(self.milk, 4)])
        data = self.client.get("/api/pedidos/cart/").json()
        self.assertEqual(data["price_discount"]["amount"], "10.00")
        self.assertIsNone(data["discount"])
        bad = self.client.post("/api/pedidos/cart/coupon/", {"code": "NOPE"}, format="json")
        self.assertEqual(bad.status_code, 400)
        coupon("BIG", "30")
        ok = self.client.post("/api/pedidos/cart/coupon/", {"code": "big"}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["price_discount"]["amount"], "10.00")
        self.assertEqual(ok.json()["discount"]["amount"], "27.00")  # 30% de los $90 que quedan
        self.assertEqual(ok.json()["coupon_code"], "BIG")
        gone = self.client.delete("/api/pedidos/cart/coupon/").json()
        self.assertEqual(gone["coupon_code"], "")
        self.assertIsNone(gone["discount"])
        self.assertEqual(gone["price_discount"]["amount"], "10.00")


class StaffApiTests(PromoBase):
    def setUp(self):
        super().setUp()
        self.admin = create_staff_member(
            email="admin@example.com", password="x", first_name="A", last_name="B", role=Role.ADMIN
        ) if False else None

    def staff(self, role):
        from django.core.management import call_command
        call_command("create_roles", verbosity=0)
        user = User.objects.create_user(email=f"{role[:3]}@example.com".replace(" ", ""), password="x")
        from django.contrib.auth.models import Group
        user.groups.add(Group.objects.get(name=role))
        c = APIClient()
        c.force_authenticate(user)
        return c

    def test_only_admin_manages_promotions(self):
        admin, catalog = self.staff(Role.ADMIN), self.staff(Role.CATALOG_MANAGER)
        body = {"name": "Verano", "kind": "coupon", "code": "verano", "discount_type": "percent", "value": "15"}
        self.assertEqual(catalog.post("/api/promociones/admin/promotions/", body, format="json").status_code, 403)
        res = admin.post("/api/promociones/admin/promotions/", body, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["code"], "VERANO")
        dup = admin.post("/api/promociones/admin/promotions/", body, format="json")
        self.assertEqual(dup.status_code, 400)

    def test_validation_rules(self):
        admin = self.staff(Role.ADMIN)
        url = "/api/promociones/admin/promotions/"
        no_code = admin.post(url, {"name": "x", "kind": "coupon", "discount_type": "percent", "value": "5"}, format="json")
        self.assertIn("code", no_code.json())
        over = admin.post(url, {"name": "x", "kind": "automatic", "discount_type": "percent", "value": "150"}, format="json")
        self.assertIn("value", over.json())
        gift = admin.post(url, {"name": "x", "kind": "gift", "buy_quantity": 3}, format="json")
        self.assertIn("gift_variant", gift.json())
        ok = admin.post(url, {"name": "3x", "kind": "gift", "buy_quantity": 3, "gift_variant": self.gift.pk}, format="json")
        self.assertEqual(ok.status_code, 201, ok.content)
        self.assertEqual(ok.json()["gift_name"], "Llavero")

    def test_cannot_delete_used_promotion_and_used_count(self):
        admin = self.staff(Role.ADMIN)
        promo = coupon("X10", "10")
        self.cart()
        services.apply_coupon(self.customer, "X10")
        services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CASH)
        row = admin.get(f"/api/promociones/admin/promotions/{promo.pk}/").json()
        self.assertEqual(row["used_count"], 1)
        self.assertEqual(admin.delete(f"/api/promociones/admin/promotions/{promo.pk}/").status_code, 400)
        options = admin.get("/api/promociones/admin/promotions/gift-options/?search=llav").json()
        self.assertEqual(len(options), 1)


class GiftDisplayTests(PromoBase):
    def test_cart_and_order_expose_gift_details(self):
        self.gift.product.description = "Un llavero muy bonito. " * 20
        self.gift.product.save()
        P.objects.create(name="3 y regalo", kind=P.Kind.GIFT, buy_quantity=3, gift_variant=self.gift)
        client = APIClient()
        client.force_authenticate(self.customer)
        self.cart([(self.milk, 3)])
        gift = client.get("/api/pedidos/cart/").json()["discount"]["gift"]
        self.assertEqual(gift["name"], "Llavero")
        self.assertEqual(gift["quantity"], 1)
        self.assertLessEqual(len(gift["description"]), 140)
        self.assertIn("image", gift)
        order = services.create_order(self.customer, fulfillment=F.PICKUP, payment_method=M.CASH)
        data = client.get(f"/api/pedidos/orders/{order.number}/").json()
        gifts = [i for i in data["items"] if i["is_gift"]]
        self.assertEqual(len(gifts), 1)
        self.assertEqual(gifts[0]["gift"]["name"], "Llavero")
        self.assertIsNone([i for i in data["items"] if not i["is_gift"]][0]["gift"])


class ScopeAndBadgeTests(PromoBase):
    def setUp(self):
        super().setUp()
        from apps.catalogo.models import Category

        self.pants_cat = Category.objects.create(name="Pantalones")
        self.skinny = Category.objects.create(name="Skinny", parent=self.pants_cat)
        self.pants = make_product("Pantalon", category=self.pants_cat)
        self.pants_v = make_variant(self.pants, "200.00", stock=20)
        self.skinny_v = make_variant(make_product("Skinny azul", category=self.skinny), "180.00", stock=20)
        self.shirt_v = make_variant(make_product("Playera"), "150.00", stock=20)

    def gift_promo(self, **kw):
        promo = P.objects.create(name="3 pantalones", kind=P.Kind.GIFT, buy_quantity=3, gift_variant=self.gift, **kw)
        promo.categories.add(self.pants_cat)
        return promo

    def test_gift_counts_only_products_in_scope_including_subcategories(self):
        self.gift_promo()
        res = promos.evaluate([(self.shirt_v, 3)], self.customer)
        self.assertIsNone(res.applied)  # 3 playeras no cuentan
        res = promos.evaluate([(self.shirt_v, 5), (self.pants_v, 2)], self.customer)
        self.assertIsNone(res.applied)
        res = promos.evaluate([(self.shirt_v, 1), (self.pants_v, 2), (self.skinny_v, 1)], self.customer)
        self.assertEqual(res.applied.gift_variant, self.gift)  # el pantalón y la subcategoría suman 3

    def test_discount_applies_only_to_eligible_subtotal(self):
        promo = automatic("10% pantalones", "10")
        promo.products.add(self.pants)
        res = promos.evaluate([(self.pants_v, 1), (self.shirt_v, 2)], self.customer)
        self.assertEqual(res.price_amount, Decimal("20.00"))  # 10% de 200, no de 500

    def test_scoped_coupon_without_eligible_items_explains_why(self):
        c = coupon("PANTS", "10")
        c.categories.add(self.pants_cat)
        res = promos.evaluate([(self.shirt_v, 1)], self.customer, "PANTS")
        self.assertIsNone(res.applied)
        self.assertIn("ciertos productos", res.coupon_error)

    def test_badges_on_public_products(self):
        self.gift_promo()
        automatic("5% en todo", "5")
        client = APIClient()
        data = client.get("/api/catalogo/products/").json()["results"]
        by_name = {p["name"]: p["promotions"] for p in data}
        self.assertEqual(by_name["Playera"][0]["label"], "5% de descuento")
        self.assertEqual(len(by_name["Playera"]), 1)
        self.assertIn("Compra 3 y llévate Llavero GRATIS", by_name["Pantalon"][0]["label"])
        self.assertEqual(by_name["Pantalon"][0]["kind"], "gift")  # el regalo va primero
        detail = client.get(f"/api/catalogo/products/{self.pants.slug}/").json()
        self.assertEqual(len(detail["promotions"]), 2)

    def test_discounted_price_shown_only_for_products_in_scope(self):
        promo = automatic("20% pantalones", "20")
        promo.categories.add(self.pants_cat)
        client = APIClient()
        data = {p["name"]: p for p in client.get("/api/catalogo/products/").json()["results"]}
        self.assertEqual(data["Pantalon"]["promo_min_price"], "160.00")
        self.assertEqual(data["Skinny azul"]["promo_min_price"], "144.00")  # subcategoría
        self.assertIsNone(data["Playera"]["promo_min_price"])
        detail = client.get(f"/api/catalogo/products/{self.pants.slug}/").json()
        self.assertEqual(detail["variants"][0]["promo_price"], "160.00")

    def test_no_struck_price_for_fixed_capped_or_minimum_promos(self):
        P.objects.create(name="$50", kind=P.Kind.AUTOMATIC, discount_type=P.DiscountType.FIXED, value=Decimal("50"))
        automatic("10% tope", "10", max_discount=Decimal("5"))
        automatic("10% mínimo", "10", min_subtotal=Decimal("500"))
        data = APIClient().get(f"/api/catalogo/products/{self.pants.slug}/").json()
        self.assertIsNone(data["promo_min_price"])
        self.assertIsNone(data["variants"][0]["promo_price"])

    def test_scope_by_variant_not_whole_product(self):
        from apps.catalogo.models import ProductVariant

        shirt = self.shirt_v.product
        other = make_variant(shirt, "150.00", stock=20, options={"Talla": "M"})
        promo = automatic("10% solo talla M", "10")
        promo.variants.add(other)
        # La variante fuera del alcance no recibe descuento; la de alcance sí.
        res = promos.evaluate([(self.shirt_v, 1)], self.customer)
        self.assertEqual(res.price_amount, 0)
        res = promos.evaluate([(self.shirt_v, 1), (other, 2)], self.customer)
        self.assertEqual(res.price_amount, Decimal("30.00"))
        data = APIClient().get(f"/api/catalogo/products/{shirt.slug}/").json()
        prices = {v["id"]: v["promo_price"] for v in data["variants"]}
        self.assertIsNone(prices[self.shirt_v.id])
        self.assertEqual(prices[other.id], "135.00")
        self.assertEqual(len(data["promotions"]), 1)  # el producto tiene una variante en promoción
        self.assertEqual(data["promotions"][0]["variant_ids"], [other.id])  # solo esa variante
        self.assertEqual(data["promo_min_price"], "135.00")

    def test_gift_counts_only_scoped_variants(self):
        from apps.catalogo.models import ProductVariant

        other = make_variant(self.pants, "200.00", stock=20, options={"Talla": "30"})
        promo = P.objects.create(name="3 talla 30", kind=P.Kind.GIFT, buy_quantity=3, gift_variant=self.gift)
        promo.variants.add(other)
        self.assertIsNone(promos.evaluate([(self.pants_v, 3)], self.customer).applied)
        self.assertEqual(promos.evaluate([(other, 3)], self.customer).applied.gift_variant, self.gift)

    def test_price_discount_and_gift_stack_in_cart_and_order(self):
        # 10% a playeras (descuento de precio) + regalo por 3 pantalones: se suman.
        automatic("10% playeras", "10").products.add(self.shirt_v.product)
        self.gift_promo()
        res = promos.evaluate([(self.pants_v, 3), (self.shirt_v, 2)], self.customer)
        self.assertEqual(res.price_amount, Decimal("30.00"))
        self.assertEqual(res.applied.gift_variant, self.gift)
        self.assertEqual(res.total_discount, Decimal("30.00"))

    def test_whole_product_badge_has_no_variant_restriction(self):
        automatic("5%", "5").products.add(self.pants)
        data = APIClient().get(f"/api/catalogo/products/{self.pants.slug}/").json()
        self.assertIsNone(data["promotions"][0]["variant_ids"])

    def test_no_badges_when_module_off_or_gift_out_of_stock(self):
        self.gift_promo()
        from apps.catalogo.models import StockMovement

        StockMovement.objects.create(variant=self.gift, quantity=-3, reason="adjustment", note="x")
        res = APIClient().get(f"/api/catalogo/products/{self.pants.slug}/").json()
        self.assertEqual(res["promotions"], [])
        StockMovement.objects.create(variant=self.gift, quantity=5, reason="adjustment", note="x")
        self.config.enable_coupons = False
        self.config.save()
        res = APIClient().get(f"/api/catalogo/products/{self.pants.slug}/").json()
        self.assertEqual(res["promotions"], [])

    def test_api_saves_scope(self):
        from django.core.management import call_command
        call_command("create_roles", verbosity=0)
        user = User.objects.create_user(email="adm@example.com", password="x")
        from django.contrib.auth.models import Group
        user.groups.add(Group.objects.get(name=Role.ADMIN))
        api = APIClient()
        api.force_authenticate(user)
        res = api.post("/api/promociones/admin/promotions/", {
            "name": "3 pantalones", "kind": "gift", "buy_quantity": 3, "gift_variant": self.gift.pk,
            "categories": [self.pants_cat.pk], "products": [self.shirt_v.product.pk],
        }, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()["scope_label"], "Pantalones, Playera")
        res = api.patch(f"/api/promociones/admin/promotions/{res.json()['id']}/", {"categories": []}, format="json")
        self.assertEqual(res.json()["scope_label"], "Playera")
