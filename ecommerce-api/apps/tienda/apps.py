from django.apps import AppConfig
from django.db.models.signals import post_migrate


def create_default_settings(sender, using="default", **kwargs):
    """Después de migrar, la tienda siempre tiene su fila de configuración."""
    from django.db import connections

    from .models import ConfiguracionTienda

    # Si la tabla aún no existe (p. ej. se migró solo otra app), no hay nada que hacer.
    tables = connections[using].introspection.table_names()
    if ConfiguracionTienda._meta.db_table not in tables:
        return

    ConfiguracionTienda.objects.using(using).get_or_create(
        pk=ConfiguracionTienda.SINGLETON_PK
    )


class TiendaConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.tienda"
    verbose_name = "Tienda"

    def ready(self):
        post_migrate.connect(
            create_default_settings,
            sender=self,
            dispatch_uid="tienda_create_default_settings",
        )
