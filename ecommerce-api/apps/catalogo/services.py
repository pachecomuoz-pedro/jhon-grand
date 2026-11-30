from django.db import transaction

from .models import ProductVariant, StockMovement


@transaction.atomic
def create_variant(product, data, user=None):
    """Crea una variante; si trae `initial_stock`, registra el movimiento inicial."""
    data = dict(data)
    initial_stock = data.pop("initial_stock", 0)
    variant = ProductVariant.objects.create(product=product, **data)
    if initial_stock:
        StockMovement.objects.create(
            variant=variant,
            quantity=initial_stock,
            reason=StockMovement.Reason.INITIAL,
            created_by=user,
        )
        variant.refresh_from_db()
    return variant
