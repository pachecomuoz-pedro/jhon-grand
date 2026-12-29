"""Roles del sistema.

Los roles son Grupos de Django (no tablas aparte). Aquí se define, en un solo lugar,
qué roles existen y qué permisos tiene cada uno. Para cambiar los permisos de un rol
se edita ROLE_PERMISSIONS y se ejecuta `python manage.py create_roles`
(el comando es idempotente: se puede correr todas las veces que haga falta).

Cuando se agreguen apps nuevas (catálogo, pedidos...) se añaden aquí sus modelos.
"""


class Role:
    ADMIN = "Administrador"
    CATALOG_MANAGER = "Encargado de catálogo"
    ORDER_MANAGER = "Encargado de pedidos"
    COURIER = "Transportista"
    CUSTOMER = "Cliente"


ALL_ROLES = (
    Role.ADMIN,
    Role.CATALOG_MANAGER,
    Role.ORDER_MANAGER,
    Role.COURIER,
    Role.CUSTOMER,
)

# Roles del personal de la tienda (los que entran al panel administrativo).
STAFF_ROLES = (
    Role.ADMIN,
    Role.CATALOG_MANAGER,
    Role.ORDER_MANAGER,
)

CATALOG_FULL = [
    ("catalogo", "category", ("view", "add", "change", "delete")),
    ("catalogo", "product", ("view", "add", "change", "delete")),
    ("catalogo", "productvariant", ("view", "add", "change", "delete")),
    ("catalogo", "productimage", ("view", "add", "change", "delete")),
    ("catalogo", "stockmovement", ("view", "add")),  # el historial no se edita ni se borra
]
CATALOG_READ = [
    ("catalogo", "category", ("view",)),
    ("catalogo", "product", ("view",)),
    ("catalogo", "productvariant", ("view",)),
    ("catalogo", "productimage", ("view",)),
    ("catalogo", "stockmovement", ("view", "add")),  # p. ej. reingresar una devolución
]

ORDERS_STAFF = [("pedidos", "order", ("view", "change"))]
# El historial de pagos se consulta; no se edita ni se borra (solo se reembolsa, que deja registro).
PAYMENTS_VIEW = [("pagos", "payment", ("view",)), ("pagos", "refund", ("view",))]

# rol -> lista de (app_label, nombre_del_modelo_en_minúsculas, acciones)
# Acciones válidas: "view", "add", "change", "delete".
# Nota: no se da "delete" sobre usuarios ni direcciones; se desactivan (is_active).
ROLE_PERMISSIONS = {
    Role.ADMIN: [
        ("users", "user", ("view", "add", "change")),
        ("users", "customerprofile", ("view", "add", "change")),
        ("users", "customerdocument", ("view",)),  # solo el Administrador ve documentos fiscales y sanitarios
        ("users", "address", ("view", "add", "change")),
        ("users", "courierprofile", ("view", "add", "change")),
        ("tienda", "configuraciontienda", ("view", "change")),
        ("tienda", "banner", ("view", "add", "change", "delete")),
        ("tienda", "legalpage", ("view", "change")),
        *CATALOG_FULL,
        *ORDERS_STAFF,
        ("pagos", "payment", ("view",)),
        ("pagos", "refund", ("view", "add")),  # solo el Administrador reembolsa
        ("notificaciones", "campaign", ("view", "add")),  # avisos personalizados; no se editan ni borran
        ("promociones", "promotion", ("view", "add", "change", "delete")),
        ("landing", "landingsection", ("view", "add", "change", "delete")),
        ("landing", "landingasset", ("view", "add")),
    ],
    Role.CATALOG_MANAGER: CATALOG_FULL,
    Role.ORDER_MANAGER: [
        *CATALOG_READ,
        *ORDERS_STAFF,
        *PAYMENTS_VIEW,
        ("users", "customerprofile", ("view",)),
        ("users", "address", ("view",)),
        ("users", "courierprofile", ("view",)),
    ],
    # Transportistas y clientes usan la API con reglas por objeto
    # ("solo mis pedidos", "solo mis direcciones"), no permisos de modelo.
    Role.COURIER: [],
    Role.CUSTOMER: [],
}
