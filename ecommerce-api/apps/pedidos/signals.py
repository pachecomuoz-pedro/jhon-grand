from django.dispatch import Signal

# Se envía (ya confirmada la transacción) cuando un pedido pasa a «Cancelado».
# La app de pagos la escucha para cancelar el cobro pendiente o reembolsar el pagado.
# Argumentos: order, by.
order_cancelled = Signal()

# Eventos del ciclo de vida del pedido (todos se envían ya confirmada la transacción).
# Los escucha la app de notificaciones para avisar al cliente por la web y por correo.
# order_placed: se creó el pedido. Argumentos: order.
order_placed = Signal()
# order_status_changed: cambió el estado. Argumentos: order, old_status, new_status, by.
order_status_changed = Signal()
# order_paid: el pedido quedó pagado (tarjeta confirmada por Stripe o pago registrado a mano). Argumentos: order.
order_paid = Signal()
