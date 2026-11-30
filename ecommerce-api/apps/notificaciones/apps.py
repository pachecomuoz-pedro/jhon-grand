from django.apps import AppConfig


class NotificacionesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.notificaciones"
    verbose_name = "Notificaciones"

    def ready(self):
        from apps.catalogo.signals import stock_changed
        from apps.pagos.signals import payment_refunded
        from apps.pedidos.signals import order_paid, order_placed, order_status_changed

        from . import handlers

        order_placed.connect(handlers.on_order_placed, dispatch_uid="notif_order_placed")
        order_status_changed.connect(handlers.on_order_status_changed, dispatch_uid="notif_order_status")
        order_paid.connect(handlers.on_order_paid, dispatch_uid="notif_order_paid")
        payment_refunded.connect(handlers.on_payment_refunded, dispatch_uid="notif_payment_refunded")
        stock_changed.connect(handlers.on_stock_changed, dispatch_uid="notif_stock_changed")
