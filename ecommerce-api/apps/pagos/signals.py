from django.dispatch import Signal

# Se envía (ya confirmada la transacción) cuando se registra un reembolso.
# La app de notificaciones avisa al cliente. Argumentos: payment, refund.
payment_refunded = Signal()
