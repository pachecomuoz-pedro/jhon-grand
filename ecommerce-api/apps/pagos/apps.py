from django.apps import AppConfig


class PagosConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.pagos"
    verbose_name = "Pagos"

    def ready(self):
        from apps.pedidos.signals import order_cancelled

        from .services import on_order_cancelled

        order_cancelled.connect(on_order_cancelled, dispatch_uid="pagos_on_order_cancelled")
