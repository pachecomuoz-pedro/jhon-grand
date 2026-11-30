"""Cálculo de promociones. `evaluate` es una función de lectura (no escribe nada)."""
from dataclasses import dataclass, field
from decimal import Decimal

from django.db.models import Q
from django.utils import timezone

from .models import Promotion

CENT = Decimal("0.01")
ZERO = Decimal("0.00")


@dataclass
class Applied:
    promotion: Promotion
    amount: Decimal                 # descuento en pesos (0 si es regalo)
    gift_variant: object = None     # ProductVariant si es regalo
    gift_quantity: int = 0

    @property
    def benefit(self):
        """Valor para comparar promociones entre sí."""
        if self.gift_variant is not None:
            return (self.gift_variant.price * self.gift_quantity).quantize(CENT)
        return self.amount


@dataclass
class Evaluation:
    applied: Applied | None = None
    coupon_error: str = ""
    coupon_code: str = ""
    skipped: list = field(default_factory=list)
    # Descuentos «de precio» (automáticos en % limpios): siempre aplican, aparte del mejor beneficio.
    price_amount: Decimal = Decimal("0.00")
    price_promotions: list = field(default_factory=list)  # [(promo, monto)]

    @property
    def price_name(self):
        return " + ".join(p.name for p, _ in self.price_promotions)

    @property
    def price_main(self):
        """Promoción de precio que más aportó (la que se guarda en el pedido si no hay otra)."""
        return max(self.price_promotions, key=lambda x: x[1])[0] if self.price_promotions else None

    @property
    def total_discount(self):
        return self.price_amount + (self.applied.amount if self.applied else Decimal("0.00"))


def is_price_promo(promo):
    """Descuento automático en % sin tope ni mínimo: se refleja como precio de la pieza."""
    return (
        promo.kind == Promotion.Kind.AUTOMATIC
        and promo.discount_type == Promotion.DiscountType.PERCENT
        and promo.max_discount is None
        and not promo.min_subtotal
    )


def category_tree_ids(ids):
    """Las categorías indicadas más todas sus subcategorías."""
    from apps.catalogo.models import Category

    wanted = set(ids)
    if not wanted:
        return wanted
    children = {}
    for cid, parent in Category.objects.values_list("id", "parent_id"):
        children.setdefault(parent, []).append(cid)
    stack = list(wanted)
    while stack:
        for child in children.get(stack.pop(), []):
            if child not in wanted:
                wanted.add(child)
                stack.append(child)
    return wanted


def scope_of(promotion):
    """(ids de categorías incl. subcategorías, ids de productos, ids de variantes) o None si aplica a toda la tienda."""
    cats = {c.id for c in promotion.categories.all()}
    prods = {p.id for p in promotion.products.all()}
    variants = {v.id for v in promotion.variants.all()}
    if not (cats or prods or variants):
        return None
    return category_tree_ids(cats), prods, variants


def in_scope(scope, product, variant=None):
    """¿Aplica a esta variante? Sin variante (listados): ¿aplica a alguna variante del producto?"""
    if scope is None:
        return True
    cats, prods, variants = scope
    if product.id in prods or product.category_id in cats:
        return True
    if variant is not None:
        return variant.id in variants
    return any(v.id in variants for v in product.variants.all())


def eligible_items(promotion, items):
    """Partes del carrito a las que aplica la promoción (todas si no tiene alcance)."""
    scope = scope_of(promotion)
    return [(v, q) for v, q in items if in_scope(scope, v.product, v)]


def normalize_code(code):
    return (code or "").strip().upper()


def redemptions(promotion, user=None):
    """Usos en pedidos NO cancelados (cancelar un pedido libera el uso)."""
    from apps.pedidos.models import Order

    qs = Order.objects.filter(promotion=promotion).exclude(status=Order.Status.CANCELLED)
    if user is not None:
        qs = qs.filter(customer=user)
    return qs.count()


def availability_problem(promotion, subtotal, user, now=None):
    """Motivo por el que NO aplica (texto para el cliente) o None si aplica."""
    now = now or timezone.now()
    if not promotion.is_active:
        return "Este cupón no está disponible."
    if promotion.starts_at and now < promotion.starts_at:
        return "Este cupón todavía no está vigente."
    if promotion.ends_at and now >= promotion.ends_at:
        return "Este cupón ya venció."
    if subtotal < promotion.min_subtotal:
        return f"Este cupón aplica en compras desde ${promotion.min_subtotal:.2f}."
    if promotion.max_redemptions is not None and redemptions(promotion) >= promotion.max_redemptions:
        return "Este cupón ya alcanzó su límite de usos."
    if (
        promotion.max_per_customer is not None
        and user is not None
        and redemptions(promotion, user) >= promotion.max_per_customer
    ):
        return "Ya usaste este cupón el máximo de veces permitido."
    return None


def discount_amount(promotion, subtotal):
    if promotion.discount_type == Promotion.DiscountType.PERCENT:
        amount = (subtotal * promotion.value / Decimal(100)).quantize(CENT)
        if promotion.max_discount is not None:
            amount = min(amount, promotion.max_discount)
    else:
        amount = Decimal(promotion.value).quantize(CENT)
    return min(amount, subtotal)


def gift_candidate(promotion, units, subtotal, now):  # units/subtotal = solo lo que aplica
    """Regalo si se cumple la condición y hay existencias; si no, None."""
    if availability_problem(promotion, subtotal, None, now) is not None:
        return None
    variant = promotion.gift_variant
    if variant is None or not (variant.is_active and variant.product.is_active):
        return None
    if units < (promotion.buy_quantity or 0):
        return None
    if variant.track_inventory and variant.stock < 1:
        return None
    return Applied(promotion, ZERO, gift_variant=variant, gift_quantity=1)


def evaluate(items, user, coupon_code="", now=None):
    """items: lista de (variant, cantidad).

    Los descuentos «de precio» (automáticos en % sin tope ni mínimo) se aplican siempre por variante,
    igual que el precio tachado de la tienda. Sobre lo que queda compiten cupón, monto fijo, con
    tope/mínimo y regalos: gana la ÚNICA promoción que más beneficia.

    El cupón escrito por el cliente se valida aparte: si es inválido se informa en
    `coupon_error` pero las promociones automáticas siguen aplicando.
    """
    now = now or timezone.now()
    subtotal = sum((v.price * q for v, q in items), ZERO).quantize(CENT)
    units = sum(q for _, q in items)
    result = Evaluation(coupon_code=normalize_code(coupon_code))
    if not items:
        return result

    candidates = []
    live = (
        Promotion.objects.filter(is_active=True)
        .filter(Q(starts_at__isnull=True) | Q(starts_at__lte=now), Q(ends_at__isnull=True) | Q(ends_at__gt=now))
        .select_related("gift_variant__product")
        .prefetch_related("categories", "products", "variants")
    )

    # 1) Descuentos de precio: el mayor % que aplique a cada variante.
    price_scopes = []
    for promo in live.filter(kind=Promotion.Kind.AUTOMATIC):
        if is_price_promo(promo) and availability_problem(promo, ZERO, user, now) is None:
            price_scopes.append((promo, scope_of(promo)))
    net = {}  # variant.id -> total de la línea ya con descuento de precio
    contributed = {}
    for v, q in items:
        line = v.price * q
        best = None
        for promo, scope in price_scopes:
            if in_scope(scope, v.product, v) and (best is None or promo.value > best.value):
                best = promo
        if best is not None:
            cut = (line * best.value / Decimal(100)).quantize(CENT)
            line -= cut
            contributed[best.id] = (best, contributed.get(best.id, (best, ZERO))[1] + cut)
        net[v.id] = line
    result.price_promotions = list(contributed.values())
    result.price_amount = sum((c for _, c in result.price_promotions), ZERO)

    def measure(promo):
        part = eligible_items(promo, items)
        return sum((net[v.id] for v, q in part), ZERO).quantize(CENT), sum(q for _, q in part)

    for promo in live.filter(kind=Promotion.Kind.AUTOMATIC):
        if is_price_promo(promo):
            continue
        sub, count = measure(promo)
        if count and availability_problem(promo, sub, user, now) is None:
            amount = discount_amount(promo, sub)
            if amount > 0:
                candidates.append(Applied(promo, amount))
    for promo in live.filter(kind=Promotion.Kind.GIFT):
        if user is not None and promo.max_per_customer is not None:
            if redemptions(promo, user) >= promo.max_per_customer:
                continue
        sub, count = measure(promo)
        gift = gift_candidate(promo, count, sub, now)
        if gift:
            candidates.append(gift)

    if result.coupon_code:
        promo = (
            Promotion.objects.filter(kind=Promotion.Kind.COUPON, code=result.coupon_code)
            .prefetch_related("categories", "products", "variants")
            .first()
        )
        if promo is None:
            result.coupon_error = "Ese cupón no existe."
        else:
            sub, count = measure(promo)
            if scope_of(promo) is not None and not count:
                result.coupon_error = "Este cupón solo aplica a ciertos productos y no hay ninguno en tu carrito."
            else:
                problem = availability_problem(promo, sub, user, now)
                if problem:
                    result.coupon_error = problem
                else:
                    candidates.append(Applied(promo, discount_amount(promo, sub)))

    if candidates:
        # Gana el mayor beneficio; en empate, el cupón (el cliente lo pidió explícitamente).
        candidates.sort(
            key=lambda a: (a.benefit, a.promotion.kind == Promotion.Kind.COUPON), reverse=True
        )
        best = candidates[0]
        if best.benefit > 0:
            result.applied = best
        if result.coupon_code and not result.coupon_error:
            if best.promotion.kind != Promotion.Kind.COUPON:
                result.coupon_error = "Ya tienes una promoción que te da más descuento; no se pueden sumar."
    return result


# --------------------------------------------------------------------------- #
# Etiquetas públicas de promoción en los productos
# --------------------------------------------------------------------------- #


def _money(value):
    value = Decimal(value)
    return f"${value:.0f}" if value == value.to_integral_value() else f"${value:.2f}"


def badge_label(promo):
    if promo.kind == Promotion.Kind.GIFT:
        v = promo.gift_variant
        gift = v.product.name if v else "un regalo"
        return f"Compra {promo.buy_quantity} y llévate {gift} GRATIS"
    amount = f"{promo.value.normalize():f}%" if promo.discount_type == Promotion.DiscountType.PERCENT else _money(promo.value)
    label = f"{amount} de descuento"
    if promo.min_subtotal > 0:
        label += f" en compras desde {_money(promo.min_subtotal)}"
    return label


def live_public_promotions(now=None):
    """Promociones sin código (automáticas y regalos) vigentes, listas para mostrarse en productos."""
    from apps.tienda.models import ConfiguracionTienda

    if not ConfiguracionTienda.load().enable_coupons:
        return []
    now = now or timezone.now()
    qs = (
        Promotion.objects.filter(is_active=True, kind__in=[Promotion.Kind.AUTOMATIC, Promotion.Kind.GIFT])
        .filter(Q(starts_at__isnull=True) | Q(starts_at__lte=now), Q(ends_at__isnull=True) | Q(ends_at__gt=now))
        .select_related("gift_variant__product")
        .prefetch_related("categories", "products", "variants")
    )
    out = []
    for promo in qs:
        if promo.max_redemptions is not None and redemptions(promo) >= promo.max_redemptions:
            continue
        if promo.kind == Promotion.Kind.GIFT:
            v = promo.gift_variant
            if v is None or not (v.is_active and v.product.is_active) or (v.track_inventory and v.stock < 1):
                continue
        out.append((promo, scope_of(promo)))
    return out


def scope_variant_ids(scope, product):
    """None si la promoción aplica a todas las variantes del producto; si no, ids de las variantes que cubre."""
    if scope is None:
        return None
    cats, prods, variants = scope
    if product.id in prods or product.category_id in cats:
        return None
    return [v.id for v in product.variants.all() if v.id in variants]


def badges_for_product(product, live, limit=2):
    """[{id, kind, label, variant_ids}] de las promociones que aplican a un producto (regalos primero).

    `variant_ids` es None cuando aplica a todas las variantes; si no, la lista de las que cubre.
    """
    found = [(p, scope) for p, scope in live if in_scope(scope, product)]
    found.sort(key=lambda x: x[0].kind != Promotion.Kind.GIFT)
    return [
        {"id": p.id, "kind": p.kind, "label": badge_label(p), "variant_ids": scope_variant_ids(scope, product)}
        for p, scope in found[:limit]
    ]


def best_percent(product, live, variant=None):
    """Mayor % de descuento automático «limpio» (sin mínimo ni tope) que aplica al producto/variante, o None.

    Solo estos se pueden reflejar como precio tachado por pieza; los de monto fijo, con tope o
    con compra mínima dependen del carrito y se muestran como etiqueta.
    """
    best = None
    for p, scope in live:
        if (
            is_price_promo(p)
            and in_scope(scope, product, variant)
            and (best is None or p.value > best)
        ):
            best = p.value
    return best


def promo_price(price, percent):
    if percent is None:
        return None
    return (Decimal(price) * (Decimal(100) - percent) / Decimal(100)).quantize(CENT)
