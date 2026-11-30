from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand

from apps.users.roles import ALL_ROLES, ROLE_PERMISSIONS


class Command(BaseCommand):
    help = (
        "Crea (o actualiza) los roles del sistema y sus permisos según "
        "apps/users/roles.py. Es idempotente. Ejecutar después de `migrate`."
    )

    def handle(self, *args, **options):
        for role in ALL_ROLES:
            group, created = Group.objects.get_or_create(name=role)

            permissions = []
            for app_label, model, actions in ROLE_PERMISSIONS.get(role, []):
                for action in actions:
                    codename = f"{action}_{model}"
                    try:
                        permissions.append(
                            Permission.objects.get(
                                content_type__app_label=app_label, codename=codename
                            )
                        )
                    except Permission.DoesNotExist:
                        self.stderr.write(
                            self.style.WARNING(
                                f"  Permiso inexistente: {app_label}.{codename} "
                                f"(¿falta migrar?)"
                            )
                        )
            # set() deja al rol exactamente con lo definido en roles.py.
            group.permissions.set(permissions)

            estado = "creado" if created else "actualizado"
            self.stdout.write(
                self.style.SUCCESS(f"Rol '{role}' {estado} ({len(permissions)} permisos)")
            )
