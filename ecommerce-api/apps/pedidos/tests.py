from decimal import Decimal

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalogo.models import StockMovement
from apps.catalogo.tests import make_product, make_variant
from apps.tienda.models import ConfiguracionTienda
from apps.users.models import Address, User
from apps.users.roles import Role
from apps.users.services import create_staff_member, register_customer

from . import services
from .models import Cart, Order, OrderStatusHistory
from .services import OrderError

F, M, S = Order.Fulfillment, Order.PaymentMethod, Order.Status
API = "/api/pedidos/"


def make_address(customer, **kw):
    data = dict(
        customer=customer.customer_profile, label="Casa", recipient_name="Ana Pérez",
        phone="5512345678", street="Reforma", exterior_number="1", neighborhood="Juárez",
        city="CDMX", state="CDMX", postal_code="06600",
    )
    data.update(kw)
    return Address.objects.create(**data)


class OrdersBase(TestCase):
    def setUp(self):
        self.customer = register_customer(
            email="cliente@example.com", password="x", first_name="Ana",
            last_name="Pérez", phone="5512345678",
        )
        self.address = make_address(self.customer)
        self.milk = make_variant(make_product("Leche"), "25.00", stock=10)
        self.bread = make_variant(make_product("Pan"), "10.50", stock=5)
        self.config = ConfiguracionTienda.load()
        self.config.enable_pickup = True
        self.config.shipping_flat_rate = Decimal("30.00")
        self.config.free_shipping_threshold = Decimal("200.00")
        self.config.save()

    def place(self, user=None, items=None, fulfillment=F.DELIVERY, payment=M.CASH):
        user = user or self.customer
        for variant, quantity in items or [(self.milk, 2)]:
            services.add_to_cart(user, variant, quantity)
        address = self.address if fulfillment == F.DELIVERY else None
        return services.create_order(user, fulfillment=fulfillment, payment_method=payment, address=address)

    def stock(self, variant):
        variant.refresh_from_db()
        return variant.stock


class CartServiceTests(OrdersBase):
    def test_add_accumulates_and_respects_stock(self):
        services.add_to_cart(self.customer, self.milk, 4)
        item = services.add_to_cart(self.customer, self.milk, 5)
        self.assertEqual(item.quantity, 9)
        with self.assertRaises(OrderError) as ctx:
            services.add_to_cart(self.customer, self.milk, 2)
        self.assertIn("solo quedan 10", ctx.exception.messages[0])
        self.assertEqual(Cart.objects.get(user=self.customer).items.get().quantity, 9)

    def test_sold_out_and_unavailable_products_cannot_be_added(self):
        sold_out = make_variant(make_product("Agotado"), "5.00")
        with self.assertRaises(OrderError) as ctx:
            services.add_to_cart(self.customer, sold_out, 1)
        self.assertIn("agotado", ctx.exception.messages[0])
        self.bread.product.is_active = False
        self.bread.product.save()
        with self.assertRaises(OrderError):
            services.add_to_cart(self.customer, self.bread, 1)

    def test_untracked_variants_ignore_stock(self):
        service = make_variant(make_product("Servicio"), "5.00", track_inventory=False)
        self.assertEqual(services.add_to_cart(self.customer, service, 500).quantity, 500)

    def test_merge_is_lenient(self):
        services.add_to_cart(self.customer, self.milk, 2)
        inactive = make_variant(make_product("Oculto"), "5.00", stock=3, is_active=False)
        services.merge_into_cart(
            self.customer, [(self.milk.id, 99), (inactive.id, 1), (999999, 1), (self.bread.id, 2)]
        )
        quantities = {i.variant_id: i.quantity for i in Cart.objects.get(user=self.customer).items.all()}
        self.assertEqual(quantities, {self.milk.id: 10, self.bread.id: 2})


class CheckoutTests(OrdersBase):
    def test_delivery_order_totals_snapshots_and_stock(self):
        services.add_to_cart(self.customer, self.milk, 2)
        services.add_to_cart(self.customer, self.bread, 1)
        order = services.create_order(
            self.customer, fulfillment=F.DELIVERY, payment_method=M.CASH,
            address=self.address, notes="Tocar timbre",
        )
        self.assertEqual(order.number, f"P{order.pk:06d}")
        self.assertEqual(
            (order.subtotal, order.shipping_cost, order.total),
            (Decimal("60.50"), Decimal("30.00"), Decimal("90.50")),
        )
        self.assertEqual((order.status, order.payment_status), (S.PENDING, Order.PaymentStatus.PENDING))
        self.assertEqual(order.customer_name, "Ana Pérez")
        self.assertEqual(order.shipping_address["street"], "Reforma")
        self.assertEqual(order.notes, "Tocar timbre")

        self.assertEqual({i.product_name: i.quantity for i in order.items.all()}, {"Leche": 2, "Pan": 1})
        self.assertEqual((self.stock(self.milk), self.stock(self.bread)), (8, 4))
        movement = self.milk.movements.get(reason=StockMovement.Reason.SALE)
        self.assertEqual((movement.quantity, movement.note), (-2, f"Pedido {order.number}"))
        self.assertEqual(Cart.objects.get(user=self.customer).items.count(), 0)
        self.assertEqual(order.history.count(), 1)

    def test_order_keeps_its_copy_when_catalog_and_address_change(self):
        order = self.place()
        self.milk.price = Decimal("99.00")
        self.milk.save()
        self.address.street = "Otra calle"
        self.address.save()
        order.refresh_from_db()
        self.assertEqual(order.items.get().unit_price, Decimal("25.00"))
        self.assertEqual(order.total, Decimal("80.00"))  # 50 + 30 de envío
        self.assertEqual(order.shipping_address["street"], "Reforma")

    def test_free_shipping_threshold_and_pickup(self):
        free = self.place(items=[(self.milk, 8)])  # 200.00 alcanza el envío gratis
        self.assertEqual((free.shipping_cost, free.total), (Decimal("0.00"), Decimal("200.00")))
        pickup = self.place(items=[(self.bread, 1)], fulfillment=F.PICKUP)
        self.assertEqual((pickup.shipping_cost, pickup.shipping_address), (Decimal("0.00"), {}))

    def test_rejections_leave_nothing_behind(self):
        other = register_customer(email="otra@example.com", password="x")
        foreign = make_address(other)

        def fails(expected, **kw):
            args = dict(fulfillment=F.DELIVERY, payment_method=M.CASH, address=self.address)
            args.update(kw)
            with self.assertRaises(OrderError) as ctx:
                services.create_order(self.customer, **args)
            self.assertIn(expected, " ".join(ctx.exception.messages))

        fails("vacío")  # carrito vacío
        services.add_to_cart(self.customer, self.milk, 2)
        fails("dirección de entrega", address=None)
        fails("no es válida", address=foreign)
        fails("Tipo de entrega", fulfillment="otro")

        self.config.enable_pickup = False
        self.config.save()
        fails("recoger en tienda", fulfillment=F.PICKUP, address=None)
        self.config.enable_delivery = False
        self.config.save()
        fails("envío a domicilio")
        self.config.enable_delivery = True
        self.config.min_order_amount = Decimal("100.00")
        self.config.save()
        fails("100.00")
        self.config.min_order_amount = Decimal("0.00")
        self.config.maintenance_mode = True
        self.config.save()
        fails("mantenimiento")
        self.config.maintenance_mode = False
        self.config.save()

        self.address.is_active = False
        self.address.save()
        fails("no es válida")

        self.assertEqual(Order.objects.count(), 0)
        self.assertEqual(self.stock(self.milk), 10)
        self.assertEqual(Cart.objects.get(user=self.customer).items.count(), 1)

    def test_stock_or_availability_changed_after_adding_to_cart(self):
        services.add_to_cart(self.customer, self.milk, 2)
        services.add_to_cart(self.customer, self.bread, 1)
        StockMovement.objects.create(variant=self.milk, quantity=-9, reason="adjustment")
        self.bread.product.is_active = False
        self.bread.product.save()
        with self.assertRaises(OrderError) as ctx:
            services.create_order(
                self.customer, fulfillment=F.DELIVERY, payment_method=M.CASH, address=self.address
            )
        text = " ".join(ctx.exception.messages)
        self.assertIn("solo quedan 1", text)
        self.assertIn("ya no está disponible", text)
        self.assertEqual((Order.objects.count(), self.stock(self.bread)), (0, 5))

    def test_untracked_variant_does_not_touch_inventory(self):
        service = make_variant(make_product("Servicio"), "5.00", track_inventory=False)
        order = self.place(items=[(service, 3)])
        self.assertFalse(order.items.get().tracked_stock)
        self.assertEqual(service.movements.count(), 0)
        services.change_status(order, S.CANCELLED)
        self.assertEqual(service.movements.count(), 0)


class StatusTests(OrdersBase):
    def test_delivery_flow_marks_cash_orders_as_paid(self):
        order = self.place()
        for status in (S.CONFIRMED, S.PREPARING, S.READY, S.SHIPPED, S.DELIVERED):
            order = services.change_status(order, status, note=f"a {status}")
        self.assertEqual(order.status, S.DELIVERED)
        self.assertEqual(order.payment_status, Order.PaymentStatus.PAID)
        self.assertIsNotNone(order.paid_at)
        self.assertEqual(
            list(order.history.values_list("to_status", flat=True)),
            ["pending", "confirmed", "preparing", "ready", "shipped", "delivered"],
        )

    def test_invalid_transitions(self):
        order = self.place()
        for target in (S.DELIVERED, S.SHIPPED, S.READY, S.PENDING):
            with self.assertRaises(OrderError, msg=target):
                services.change_status(order, target)
        order = services.change_status(order, S.CONFIRMED)
        order = services.change_status(order, S.PREPARING)
        order = services.change_status(order, S.READY)
        with self.assertRaises(OrderError):  # un envío debe pasar por «En camino»
            services.change_status(order, S.DELIVERED)

    def test_pickup_flow(self):
        order = self.place(items=[(self.bread, 1)], fulfillment=F.PICKUP)
        for status in (S.CONFIRMED, S.PREPARING, S.READY):
            order = services.change_status(order, status)
        with self.assertRaises(OrderError):
            services.change_status(order, S.SHIPPED)
        order = services.change_status(order, S.DELIVERED)
        self.assertEqual(order.status, S.DELIVERED)

    def test_cancel_restocks_and_blocks_further_changes(self):
        order = self.place()
        self.assertEqual(self.stock(self.milk), 8)
        order = services.change_status(order, S.CANCELLED, note="Sin repartidor")
        self.assertEqual(self.stock(self.milk), 10)
        self.assertEqual(self.milk.movements.filter(reason=StockMovement.Reason.RETURN).count(), 1)
        with self.assertRaises(OrderError):
            services.change_status(order, S.CONFIRMED)
        with self.assertRaises(OrderError):
            services.change_status(order, S.CANCELLED)
        self.assertEqual(self.stock(self.milk), 10)

    def test_cancelling_a_paid_order_marks_it_for_refund(self):
        order = self.place(payment=M.TRANSFER)
        services.mark_paid(order)
        order = services.change_status(order, S.CANCELLED)
        self.assertEqual(order.payment_status, Order.PaymentStatus.REFUNDED)

    def test_customer_cancellation_rules(self):
        other = register_customer(email="otra@example.com", password="x")
        order = self.place()
        with self.assertRaises(OrderError):
            services.customer_cancel(order, other)
        order = services.customer_cancel(order, self.customer)
        self.assertEqual(order.status, S.CANCELLED)
        self.assertEqual(order.history.last().changed_by, self.customer)

        confirmed = services.change_status(self.place(), S.CONFIRMED)
        with self.assertRaises(OrderError):
            services.customer_cancel(confirmed, self.customer)
        paid_pending = self.place(payment=M.TRANSFER)
        services.mark_paid(paid_pending)
        with self.assertRaises(OrderError):
            services.customer_cancel(paid_pending, self.customer)

    def test_mark_paid_rules(self):
        order = self.place(payment=M.TRANSFER)
        paid = services.mark_paid(order)
        self.assertEqual(paid.payment_status, Order.PaymentStatus.PAID)
        self.assertIsNotNone(paid.paid_at)
        with self.assertRaises(OrderError):
            services.mark_paid(order)
        cancelled = services.change_status(self.place(), S.CANCELLED)
        with self.assertRaises(OrderError):
            services.mark_paid(cancelled)


class CartApiTests(OrdersBase):
    def setUp(self):
        super().setUp()
        self.api = APIClient()
        self.api.force_authenticate(self.customer)

    def test_requires_login(self):
        self.assertEqual(APIClient().get(f"{API}cart/").status_code, 401)
        self.assertEqual(APIClient().post(f"{API}checkout/", {}, format="json").status_code, 401)

    def test_add_view_update_and_remove(self):
        response = self.api.post(f"{API}cart/items/", {"variant": self.milk.id, "quantity": 2}, format="json")
        self.assertEqual(response.status_code, 201, response.content)
        cart = response.json()
        row = cart["items"][0]
        self.assertEqual((row["product"]["name"], row["unit_price"], row["line_total"], row["issue"]),
                         ("Leche", "25.00", "50.00", None))
        self.assertEqual((cart["item_count"], cart["subtotal"], cart["has_issues"]), (2, "50.00", False))

        item_url = f"{API}cart/items/{row['id']}/"
        self.assertEqual(self.api.patch(item_url, {"quantity": 3}, format="json").json()["item_count"], 3)
        self.assertEqual(self.api.patch(item_url, {"quantity": 11}, format="json").status_code, 400)
        self.assertEqual(self.api.patch(item_url, {"quantity": 0}, format="json").status_code, 400)
        self.assertEqual(self.api.delete(item_url).json()["items"], [])

    def test_add_errors(self):
        too_many = self.api.post(f"{API}cart/items/", {"variant": self.milk.id, "quantity": 11}, format="json")
        self.assertEqual(too_many.status_code, 400)
        self.assertIn("solo quedan 10", too_many.json()["detail"][0])
        self.assertEqual(self.api.post(f"{API}cart/items/", {"variant": 999999}, format="json").status_code, 400)

    def test_cart_reports_issues_with_current_data(self):
        self.api.post(f"{API}cart/items/", {"variant": self.milk.id, "quantity": 2}, format="json")
        StockMovement.objects.create(variant=self.milk, quantity=-9, reason="adjustment")
        cart = self.api.get(f"{API}cart/").json()
        self.assertTrue(cart["has_issues"])
        self.assertIn("solo quedan 1", cart["items"][0]["issue"])
        self.milk.product.is_active = False
        self.milk.product.save()
        self.assertIn("ya no está disponible", self.api.get(f"{API}cart/").json()["items"][0]["issue"])

    def test_carts_are_private(self):
        item_id = self.api.post(
            f"{API}cart/items/", {"variant": self.milk.id}, format="json"
        ).json()["items"][0]["id"]
        other = APIClient()
        other.force_authenticate(register_customer(email="otra@example.com", password="x"))
        self.assertEqual(other.get(f"{API}cart/").json()["items"], [])
        self.assertEqual(other.patch(f"{API}cart/items/{item_id}/", {"quantity": 2}, format="json").status_code, 404)
        self.assertEqual(other.delete(f"{API}cart/items/{item_id}/").status_code, 404)

    def test_merge_and_clear(self):
        payload = {"items": [{"variant": self.milk.id, "quantity": 99}, {"variant": 999999, "quantity": 1}]}
        cart = self.api.post(f"{API}cart/merge/", payload, format="json").json()
        self.assertEqual([(i["variant"]["id"], i["quantity"]) for i in cart["items"]], [(self.milk.id, 10)])
        self.assertEqual(self.api.delete(f"{API}cart/").json()["items"], [])
        self.assertEqual(self.api.post(f"{API}cart/merge/", {"items": [{"variant": 1, "quantity": 0}]}, format="json").status_code, 400)


class OrderApiTests(OrdersBase):
    def setUp(self):
        super().setUp()
        self.api = APIClient()
        self.api.force_authenticate(self.customer)

    def checkout(self, **overrides):
        data = {"fulfillment": "delivery", "payment_method": "cash", "address": self.address.id}
        data.update(overrides)
        return self.api.post(f"{API}checkout/", data, format="json")

    def test_checkout_creates_the_order(self):
        self.api.post(f"{API}cart/items/", {"variant": self.milk.id, "quantity": 2}, format="json")
        response = self.checkout(notes="Sin cebolla")
        self.assertEqual(response.status_code, 201, response.content)
        data = response.json()
        self.assertEqual((data["status"], data["total"], data["shipping_cost"]), ("pending", "80.00", "30.00"))
        self.assertEqual((data["item_count"], data["can_cancel"]), (2, True))
        self.assertEqual(data["items"][0]["product_name"], "Leche")
        self.assertEqual(data["history"][0]["to_status"], "pending")
        self.assertEqual(data["shipping_address"]["street"], "Reforma")
        self.assertEqual(self.stock(self.milk), 8)
        self.assertEqual(self.api.get(f"{API}cart/").json()["items"], [])

    def test_checkout_errors(self):
        self.assertEqual(self.checkout().status_code, 400)  # carrito vacío
        self.api.post(f"{API}cart/items/", {"variant": self.milk.id}, format="json")
        other = register_customer(email="otra@example.com", password="x")
        self.assertIn("address", self.checkout(address=make_address(other).id).json())
        self.assertEqual(self.checkout(fulfillment="dron").status_code, 400)
        self.assertEqual(self.checkout(payment_method="bitcoin").status_code, 400)
        self.assertEqual(self.checkout(address=None).status_code, 400)  # envío sin dirección
        self.assertEqual(Order.objects.count(), 0)

    def test_my_orders_are_private_and_cancellable(self):
        mine = self.place()
        other_user = register_customer(email="otra@example.com", password="x")
        theirs = self.place(user=other_user, items=[(self.bread, 1)], fulfillment=F.PICKUP)

        listing = self.api.get(f"{API}orders/").json()["results"]
        self.assertEqual([o["number"] for o in listing], [mine.number])
        self.assertEqual(self.api.get(f"{API}orders/{mine.number}/").status_code, 200)
        self.assertEqual(self.api.get(f"{API}orders/{theirs.number}/").status_code, 404)
        self.assertEqual(self.api.post(f"{API}orders/{theirs.number}/cancel/").status_code, 404)

        cancelled = self.api.post(f"{API}orders/{mine.number}/cancel/")
        self.assertEqual(cancelled.status_code, 200, cancelled.content)
        self.assertEqual((cancelled.json()["status"], cancelled.json()["can_cancel"]), ("cancelled", False))
        self.assertEqual(self.stock(self.milk), 10)
        again = self.api.post(f"{API}orders/{mine.number}/cancel/")
        self.assertEqual(again.status_code, 400)


class StaffOrderApiTests(OrdersBase):
    def setUp(self):
        super().setUp()
        call_command("create_roles", verbosity=0)
        self.manager = create_staff_member(email="pedidos@example.com", password="x", role=Role.ORDER_MANAGER)
        self.catalog = create_staff_member(email="catalogo@example.com", password="x", role=Role.CATALOG_MANAGER)
        self.order = self.place()
        self.url = f"{API}admin/orders/"

    def api_as(self, user):
        client = APIClient()
        if user is not None:
            client.force_authenticate(user)
        return client

    def test_permissions(self):
        self.assertEqual(self.api_as(None).get(self.url).status_code, 401)
        self.assertEqual(self.api_as(self.customer).get(self.url).status_code, 403)
        self.assertEqual(self.api_as(self.catalog).get(self.url).status_code, 403)
        self.assertEqual(self.api_as(self.catalog).post(f"{self.url}{self.order.number}/status/", {"status": "confirmed"}, format="json").status_code, 403)
        self.assertEqual(self.api_as(self.manager).get(self.url).status_code, 200)

    def test_list_filters_and_detail(self):
        second = self.place(items=[(self.bread, 1)], fulfillment=F.PICKUP, payment=M.TRANSFER)
        services.change_status(second, S.CONFIRMED)
        api = self.api_as(self.manager)
        numbers = lambda q="": {o["number"] for o in api.get(f"{self.url}{q}").json()["results"]}
        self.assertEqual(numbers(), {self.order.number, second.number})
        self.assertEqual(numbers("?status=confirmed"), {second.number})
        self.assertEqual(numbers("?fulfillment=delivery"), {self.order.number})
        self.assertEqual(numbers("?search=cliente@example"), {self.order.number, second.number})
        self.assertEqual(numbers(f"?search={second.number}"), {second.number})
        self.assertEqual(numbers("?search=nadie"), set())
        detail = api.get(f"{self.url}{self.order.number}/").json()
        self.assertEqual(detail["customer_email"], "cliente@example.com")

    def test_status_and_payment_actions(self):
        api = self.api_as(self.manager)
        url = f"{self.url}{self.order.number}/"
        ok = api.post(f"{url}status/", {"status": "confirmed", "note": "Revisado"}, format="json")
        self.assertEqual(ok.status_code, 200, ok.content)
        self.assertEqual(ok.json()["status"], "confirmed")
        self.assertEqual(ok.json()["history"][-1]["changed_by_name"], self.manager.email)
        self.assertEqual(ok.json()["history"][-1]["note"], "Revisado")

        self.assertEqual(api.post(f"{url}status/", {"status": "delivered"}, format="json").status_code, 400)
        self.assertEqual(api.post(f"{url}status/", {"status": "inventado"}, format="json").status_code, 400)

        paid = api.post(f"{url}mark-paid/")
        self.assertEqual((paid.status_code, paid.json()["payment_status"]), (200, "paid"))
        self.assertEqual(api.post(f"{url}mark-paid/").status_code, 400)

        cancelled = api.post(f"{url}status/", {"status": "cancelled"}, format="json")
        self.assertEqual(cancelled.json()["payment_status"], "refunded")
        self.assertEqual(self.stock(self.milk), 10)


class OrderAdminTests(OrdersBase):
    def test_admin_is_read_only(self):
        root = User.objects.create_superuser("root@example.com", "Secreta-123")
        self.client.force_login(root)
        order = self.place()
        self.assertEqual(self.client.get("/admin/pedidos/order/").status_code, 200)
        self.assertEqual(self.client.get(f"/admin/pedidos/order/{order.pk}/change/").status_code, 200)
        self.assertEqual(self.client.get("/admin/pedidos/order/add/").status_code, 403)
