import os

from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError

from apps.tienda.models import ConfiguracionTienda
from apps.users.models import User
from apps.users.roles import Role
from apps.users.services import create_staff_member


class Command(BaseCommand):
    help = (
        "Prepara una tienda nueva: crea los roles, pone su nombre y crea (o restablece) "
        "su Administrador. La contraseña se lee de --admin-password o de la variable ADMIN_PASSWORD."
    )

    def add_arguments(self, parser):
        parser.add_argument("--name", help="Nombre de la tienda.")
        parser.add_argument("--brand", help="Preset de marca a aplicar (ver apps/tienda/brands.py), p. ej. jhon_grand.")
        parser.add_argument("--lock-brand", action="store_true", help="Con --brand: bloquea el aspecto para el dueño.")
        parser.add_argument("--admin-email")
        parser.add_argument("--admin-password")
        parser.add_argument(
            "--reset-password", action="store_true",
            help="Si el usuario ya existe, cambia su contraseña y lo deja como Administrador.",
        )

    def handle(self, *args, **opts):
        call_command("create_roles", verbosity=0)

        if opts["name"]:
            config = ConfiguracionTienda.load()
            config.name = opts["name"].strip()
            config.save()
            self.stdout.write(f"Tienda: {config.name}")

        if opts["brand"]:
            from apps.tienda.brands import PRESETS, apply_brand

            if opts["brand"] not in PRESETS:
                raise CommandError(f"Marca desconocida: {opts['brand']}. Disponibles: {', '.join(sorted(PRESETS))}")
            apply_brand(ConfiguracionTienda.load(), opts["brand"], True if opts["lock_brand"] else None)
            self.stdout.write(f"Marca aplicada: {opts['brand']}")

        email = (opts["admin_email"] or "").strip().lower()
        if not email:
            return
        password = opts["admin_password"] or os.environ.get("ADMIN_PASSWORD", "")
        if not password:
            raise CommandError("Falta la contraseña (--admin-password o variable ADMIN_PASSWORD).")

        user = User.objects.filter(email__iexact=email).first()
        if user is None:
            create_staff_member(email=email, password=password, role=Role.ADMIN)
            self.stdout.write(self.style.SUCCESS(f"Administrador creado: {email}"))
        elif opts["reset_password"]:
            from apps.users.services import _group

            user.set_password(password)
            user.is_active = True
            user.save()
            user.groups.add(_group(Role.ADMIN))
            self.stdout.write(self.style.SUCCESS(f"Contraseña restablecida: {email}"))
        else:
            raise CommandError(f"{email} ya existe. Usa --reset-password para cambiar su contraseña.")
