"""Reglas de negocio de carrito y pedidos. Todo lo que cambia datos pasa por aquí."""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import prefetch_related_objects
from django.utils import timezone

from apps.catalogo.models import ProductVariant, StockMovement
from apps.promociones import services as promos
from apps.promociones.models import Promotion
from apps.tienda.models import ConfiguracionTienda
from apps.users.models import CustomerProfile, credit_options

from .models import Cart, CartItem, Order, OrderItem, OrderStatusHistory
from .signals import order_cancelled, order_paid, order_placed, order_status_changed

CENT = Decimal("0.01")


class OrderError(ValueError):
    """Error de negocio con mensajes legibles para el cliente."""

    def __init__(self, messages):
        self.messages = [messages] if isinstance(messages, str) else list(messages)
        super().__init__(" ".join(self.messages))


# --------------------------------------------------------------------------- #
# Carrito
# --------------------------------------------------------------------------- #


def get_cart(user):
    return Cart.objects.get_or_create(user=user)[0]


def sellable_problem(variant):
    """Motivo por el que la variante no se puede comprar, o None si está bien."""
    product = variant.product
    if not (variant.is_active and product.is_active and product.category.is_active):
        return f"«{product.name}» ya no está disponible."
    return None


def stock_problem(variant, quantity):
    if variant.track_inventory and quantity > variant.stock:
        name = variant.product.name
        if variant.stock <= 0:
            return f"«{name}» está agotado."
        return f"De «{name}» solo quedan {variant.stock}."
    return None


@transaction.atomic
def add_to_cart(user, variant, quantity=1):
    problem = sellable_problem(variant)
    if problem:
        raise OrderError(problem)
    cart = get_cart(user)
    item = cart.items.filter(variant=variant).first()
    new_quantity = (item.quantity if item else 0) + quantity
    problem = stock_problem(variant, new_quantity)
    if problem:
        raise OrderError(problem)
    if item:
        item.quantity = new_quantity
        item.save(update_fields=["quantity", "updated_at"])
    else:
        item = CartItem.objects.create(cart=cart, variant=variant, quantity=new_quantity)
    return item


def set_item_quantity(item, quantity):
    problem = stock_problem(item.variant, quantity)
    if problem:
        raise OrderError(problem)
    item.quantity = quantity
    item.save(update_fields=["quantity", "updated_at"])
    return item


@transaction.atomic
def merge_into_cart(user, entries):
    """Une el carrito de invitado (guardado en el navegador) con el del cliente.

    Es tolerante: lo que ya no se puede comprar se omite y las cantidades se ajustan
    a las existencias, para que iniciar sesión nunca falle por esto.
    """
    cart = get_cart(user)
    for variant_id, quantity in entries:
        variant = (
            ProductVariant.objects.select_related("product__category").filter(pk=variant_id).first()
        )
        if variant is None or sellable_problem(variant):
            continue
        item = cart.items.filter(variant=variant).first()
        total = (item.quantity if item else 0) + quantity
        if variant.track_inventory:
            total = min(total, variant.stock)
        if total < 1:
            continue
        if item:
            item.quantity = total
            item.save(update_fields=["quantity", "updated_at"])
        else:
            CartItem.objects.create(cart=cart, variant=variant, quantity=total)
    return cart


# --------------------------------------------------------------------------- #
# Promociones en el carrito
# --------------------------------------------------------------------------- #


def cart_evaluation(cart, user):
    """Promoción que aplica al carrito (la única que más beneficia) y estado del cupón."""
    if not ConfiguracionTienda.load().enable_coupons:
        return promos.Evaluation()
    items = [(i.variant, i.quantity) for i in cart.items.select_related("variant__product")]
    return promos.evaluate(items, user, cart.coupon_code)


def apply_coupon(user, code):
    config = ConfiguracionTienda.load()
    if not config.enable_coupons:
        raise OrderError("Esta tienda no usa cupones.")
    cart = get_cart(user)
    code = promos.normalize_code(code)
    if not code:
        raise OrderError("Escribe un cupón.")
    cart.coupon_code = code
    result = cart_evaluation(cart, user)
    if result.coupon_error:
        raise OrderError(result.coupon_error)
    cart.save(update_fields=["coupon_code", "updated_at"])
    return cart


def remove_coupon(user):
    cart = get_cart(user)
    if cart.coupon_code:
        cart.coupon_code = ""
        cart.save(update_fields=["coupon_code", "updated_at"])
    return cart


# --------------------------------------------------------------------------- #
# Checkout
# --------------------------------------------------------------------------- #


def address_snapshot(address):
    return {
        "label": address.label,
        "recipient_name": address.recipient_name,
        "phone": address.phone,
        "street": address.street,
        "exterior_number": address.exterior_number,
        "interior_number": address.interior_number,
        "neighborhood": address.neighborhood,
        "city": address.city,
        "state": address.state,
        "postal_code": address.postal_code,
        "country": address.country,
        "references": address.references,
        "latitude": None if address.latitude is None else str(address.latitude),
        "longitude": None if address.longitude is None else str(address.longitude),
    }


def shipping_for(config, fulfillment, subtotal):
    if fulfillment != Order.Fulfillment.DELIVERY:
        return Decimal("0.00")
    threshold = config.free_shipping_threshold
    if threshold is not None and subtotal >= threshold:
        return Decimal("0.00")
    return Decimal(config.shipping_flat_rate).quantize(CENT)


@transaction.atomic
def create_order(user, *, fulfillment, payment_method, address=None, notes="", credit_days=None):
    config = ConfiguracionTienda.load()
    if config.maintenance_mode:
        raise OrderError("La tienda está en mantenimiento. Intenta más tarde.")
    if payment_method == Order.PaymentMethod.CARD and not settings.STRIPE_SECRET_KEY:
        raise OrderError("El pago con tarjeta no está disponible en esta tienda.")
    credit_term = None
    if payment_method == Order.PaymentMethod.CREDIT:
        profile = CustomerProfile.objects.filter(user=user).first()
        options = credit_options(profile.credit_days) if profile else []
        if not options:
            raise OrderError("Tu cuenta no tiene crédito autorizado.")
        if credit_days is None and len(options) == 1:
            credit_days = options[0]
        if credit_days not in options:
            raise OrderError("Elige uno de los plazos de crédito que tienes disponibles.")
        credit_term = credit_days
    if fulfillment == Order.Fulfillment.DELIVERY:
        if not config.enable_delivery:
            raise OrderError("Esta tienda no ofrece envío a domicilio.")
        if address is None:
            raise OrderError("Elige una dirección de entrega.")
        if address.customer.user_id != user.pk or not address.is_active:
            raise OrderError("La dirección de entrega no es válida.")
    elif fulfillment == Order.Fulfillment.PICKUP:
        if not config.enable_pickup:
            raise OrderError("Esta tienda no ofrece recoger en tienda.")
    else:
        raise OrderError("Tipo de entrega no válido.")

    cart = Cart.objects.filter(user=user).first()
    items = list(cart.items.order_by("variant_id")) if cart else []
    if not items:
        raise OrderError("Tu carrito está vacío.")

    # Se bloquean las variantes en orden de id (evita bloqueos cruzados entre compras).
    variants = {
        v.pk: v
        for v in ProductVariant.objects.select_for_update()
        .filter(pk__in=[i.variant_id for i in items])
        .order_by("pk")
    }
    prefetch_related_objects(list(variants.values()), "product__category")

    problems, lines, subtotal = [], [], Decimal("0.00")
    for item in items:
        variant = variants[item.variant_id]
        problem = sellable_problem(variant) or stock_problem(variant, item.quantity)
        if problem:
            problems.append(problem)
            continue
        line_total = (variant.price * item.quantity).quantize(CENT)
        subtotal += line_total
        lines.append((variant, item.quantity, line_total))
    if problems:
        raise OrderError(problems)
    if subtotal < config.min_order_amount:
        raise OrderError(f"El pedido mínimo es de ${config.min_order_amount:.2f}.")

    # Promoción: se bloquea la fila para que los límites de uso no se rebasen con compras simultáneas.
    applied, coupon_used, evaluation = None, "", promos.Evaluation()
    if config.enable_coupons:
        list(Promotion.objects.select_for_update().filter(is_active=True))
        evaluation = promos.evaluate([(v, q) for v, q, _ in lines], user, cart.coupon_code)
        if evaluation.coupon_error and cart.coupon_code:
            raise OrderError(evaluation.coupon_error)
        applied = evaluation.applied
        if applied and applied.promotion.kind == Promotion.Kind.COUPON:
            coupon_used = applied.promotion.code
    discount = evaluation.total_discount
    main_promo = applied.promotion if applied else evaluation.price_main

    shipping = shipping_for(config, fulfillment, subtotal)
    order = Order.objects.create(
        customer=user,
        fulfillment=fulfillment,
        payment_method=payment_method,
        credit_days=credit_term,
        credit_due_date=(timezone.localdate() + timedelta(days=credit_term)) if credit_term else None,
        customer_name=user.get_full_name(),
        customer_email=user.email,
        customer_phone=user.phone,
        shipping_address=address_snapshot(address) if fulfillment == Order.Fulfillment.DELIVERY else {},
        notes=notes,
        subtotal=subtotal,
        discount_amount=discount,
        promotion=main_promo,
        discount_name=applied.promotion.name if applied else "",
        discount_code=coupon_used,
        price_discount_amount=evaluation.price_amount,
        price_discount_name=evaluation.price_name,
        shipping_cost=shipping,
        total=subtotal - discount + shipping,
    )
    for variant, quantity, line_total in lines:
        OrderItem.objects.create(
            order=order,
            variant=variant,
            product_name=variant.product.name,
            variant_label=variant.label if variant.options else "",
            sku=variant.sku or "",
            unit_price=variant.price,
            quantity=quantity,
            line_total=line_total,
            tracked_stock=variant.track_inventory,
        )
        if variant.track_inventory:
            StockMovement.objects.create(
                variant=variant, quantity=-quantity, reason=StockMovement.Reason.SALE,
                note=f"Pedido {order.number}", created_by=user,
            )
    if applied and applied.gift_variant is not None:
        gift = ProductVariant.objects.select_for_update().select_related("product").get(
            pk=applied.gift_variant.pk
        )
        if not (gift.track_inventory and gift.stock < 1):  # se acabó justo ahora: sin regalo
            OrderItem.objects.create(
                order=order, variant=gift, product_name=gift.product.name,
                variant_label=gift.label if gift.options else "", sku=gift.sku or "",
                unit_price=Decimal("0.00"), quantity=1, line_total=Decimal("0.00"),
                tracked_stock=gift.track_inventory, is_gift=True,
            )
            if gift.track_inventory:
                StockMovement.objects.create(
                    variant=gift, quantity=-1, reason=StockMovement.Reason.SALE,
                    note=f"Regalo del pedido {order.number}", created_by=user,
                )
    OrderStatusHistory.objects.create(
        order=order, from_status="", to_status=order.status, changed_by=user, note="Pedido creado"
    )
    cart.items.all().delete()
    if cart.coupon_code:
        cart.coupon_code = ""
        cart.save(update_fields=["coupon_code", "updated_at"])
    transaction.on_commit(lambda: order_placed.send(sender=Order, order=order))
    return order


# --------------------------------------------------------------------------- #
# Estados
# --------------------------------------------------------------------------- #

S = Order.Status
TRANSITIONS = {
    S.PENDING: {S.CONFIRMED, S.CANCELLED},
    S.CONFIRMED: {S.PREPARING, S.CANCELLED},
    S.PREPARING: {S.READY, S.CANCELLED},
    S.READY: {S.SHIPPED, S.DELIVERED, S.CANCELLED},
    S.SHIPPED: {S.DELIVERED},
    S.DELIVERED: set(),
    S.CANCELLED: set(),
}


@transaction.atomic
def change_status(order, new_status, *, by=None, note=""):
    order = Order.objects.select_for_update().get(pk=order.pk)
    old_status = order.status
    labels = dict(Order.Status.choices)
    if new_status not in TRANSITIONS.get(old_status, set()):
        raise OrderError(
            f"No se puede pasar de «{labels.get(old_status)}» a «{labels.get(new_status, new_status)}»."
        )
    if (
        order.payment_method == Order.PaymentMethod.CARD
        and order.payment_status != Order.PaymentStatus.PAID
        and new_status != S.CANCELLED
    ):
        raise OrderError("El pago con tarjeta de este pedido aún no se ha confirmado.")
    delivery = order.fulfillment == Order.Fulfillment.DELIVERY
    if new_status == S.SHIPPED and not delivery:
        raise OrderError("Un pedido para recoger en tienda no tiene estado «En camino».")
    if new_status == S.DELIVERED and old_status == S.READY and delivery:
        raise OrderError("Un envío a domicilio debe pasar primero por «En camino».")

    if new_status == S.CANCELLED:
        for item in order.items.select_related("variant"):
            if item.tracked_stock:
                StockMovement.objects.create(
                    variant=item.variant, quantity=item.quantity,
                    reason=StockMovement.Reason.RETURN,
                    note=f"Cancelación del pedido {order.number}", created_by=by,
                )
        if order.payment_status == Order.PaymentStatus.PAID:
            order.payment_status = Order.PaymentStatus.REFUNDED  # el reembolso real es manual
    if new_status == S.DELIVERED and order.payment_method == Order.PaymentMethod.CASH:
        if order.payment_status != Order.PaymentStatus.PAID:
            order.payment_status = Order.PaymentStatus.PAID
            order.paid_at = timezone.now()

    order.status = new_status
    order.save()
    OrderStatusHistory.objects.create(
        order=order, from_status=old_status, to_status=new_status, changed_by=by, note=note[:255]
    )
    transaction.on_commit(
        lambda: order_status_changed.send(
            sender=Order, order=order, old_status=old_status, new_status=new_status, by=by
        )
    )
    if new_status == S.CANCELLED:
        # Fuera de la transacción: quien escuche puede llamar a servicios externos (Stripe).
        transaction.on_commit(lambda: order_cancelled.send(sender=Order, order=order, by=by))
    return order


def customer_cancel(order, user):
    order = Order.objects.get(pk=order.pk)  # estado actual, no el de una copia vieja
    if order.customer_id != user.pk:
        raise OrderError("Este pedido no es tuyo.")
    if order.status != S.PENDING or order.payment_status == Order.PaymentStatus.PAID:
        raise OrderError("Ya no puedes cancelar este pedido. Comunícate con la tienda.")
    return change_status(order, S.CANCELLED, by=user, note="Cancelado por el cliente")


@transaction.atomic
def mark_paid(order, *, by=None, settled_via=""):
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status == S.CANCELLED:
        raise OrderError("No se puede marcar como pagado un pedido cancelado.")
    if order.payment_status == Order.PaymentStatus.PAID:
        raise OrderError("El pedido ya está pagado.")
    if order.payment_method == Order.PaymentMethod.CARD:
        raise OrderError("Los pagos con tarjeta los confirma Stripe automáticamente.")
    order.payment_status = Order.PaymentStatus.PAID
    order.paid_at = timezone.now()
    if order.payment_method == Order.PaymentMethod.CREDIT:
        order.credit_settled_via = settled_via if settled_via in ("transfer", "cash", "other") else ""
    order.save()
    transaction.on_commit(lambda: order_paid.send(sender=Order, order=order))
    return order
