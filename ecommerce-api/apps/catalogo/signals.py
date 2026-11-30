from django.dispatch import Signal

# Se envía (al confirmarse la transacción) cada vez que cambian las existencias de una variante.
# Args: variant_id, old_stock, new_stock. Quien escuche decide qué hacer (p. ej. avisar al personal).
stock_changed = Signal()
