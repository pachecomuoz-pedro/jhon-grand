from django.core.management.base import BaseCommand, CommandError

from apps.tienda.brands import PRESETS, apply_brand
from apps.tienda.models import ConfiguracionTienda


class Command(BaseCommand):
    help = "Aplica el aspecto de una marca (colores, tipografías, logos, nombre y eslogan) a la tienda."

    def add_arguments(self, parser):
        parser.add_argument("brand", choices=sorted(PRESETS), help="Nombre del preset.")
        parser.add_argument("--lock", action="store_true", help="Bloquea la marca: el dueño ya no puede cambiar el aspecto.")
        parser.add_argument("--unlock", action="store_true", help="Quita el bloqueo de marca.")

    def handle(self, *args, **opts):
        if opts["lock"] and opts["unlock"]:
            raise CommandError("Elige --lock o --unlock, no ambos.")
        lock = True if opts["lock"] else False if opts["unlock"] else None
        config = apply_brand(ConfiguracionTienda.load(), opts["brand"], lock)
        estado = "bloqueada" if config.brand_locked else "editable"
        self.stdout.write(self.style.SUCCESS(f"Marca «{opts['brand']}» aplicada ({estado})."))
