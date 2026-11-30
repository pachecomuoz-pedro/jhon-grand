from rest_framework.permissions import BasePermission, DjangoModelPermissions


class ModelPermissions(DjangoModelPermissions):
    """Permisos por modelo según el rol del usuario.

    A diferencia de DjangoModelPermissions, también exige el permiso `view_` para
    leer (GET), para que un rol sin acceso no pueda ni listar.
    GET -> view, POST -> add, PUT/PATCH -> change, DELETE -> delete.
    """

    perms_map = {
        **DjangoModelPermissions.perms_map,
        "GET": ["%(app_label)s.view_%(model_name)s"],
        "OPTIONS": ["%(app_label)s.view_%(model_name)s"],
        "HEAD": ["%(app_label)s.view_%(model_name)s"],
    }


def require_perm(codename):
    """Permiso para acciones propias (@action): exige un permiso concreto, p. ej.
    require_perm("pedidos.change_order"). Se usa porque DjangoModelPermissions pediría
    `add_` en todo POST."""

    class HasPerm(BasePermission):
        def has_permission(self, request, view):
            user = request.user
            return bool(user and user.is_authenticated and user.has_perm(codename))

    HasPerm.__name__ = f"Requires_{codename.replace('.', '_')}"
    return HasPerm
