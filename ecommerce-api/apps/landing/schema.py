"""Esquema de la landing: qué secciones existen y qué campos editables tiene cada una.

Es la única fuente de verdad: el API lo valida, el panel de administración dibuja sus
formularios a partir de él y la tienda sabe qué esperar. Para agregar un campo o una
sección nueva basta con editar este archivo (y su contenido por defecto en defaults.py).

Tipos de campo: text, textarea, link, select, image, video y list (lista de objetos con sus
propios campos).
"""

ICONS = {
    "verified": "Autenticidad",
    "cold": "Red fría",
    "truck": "Logística y entregas",
    "shield": "Garantía y cumplimiento",
    "support": "Atención y asesoría",
    "inventory": "Inventario y surtido",
    "receipt": "Facturación",
    "pharmacy": "Farmacia",
}


def text(name, label, max_length=120, help=""):
    return {"name": name, "label": label, "type": "text", "max_length": max_length, "help": help}


def textarea(name, label, max_length=400, help=""):
    return {"name": name, "label": label, "type": "textarea", "max_length": max_length, "help": help}


def link(name, label, help="Una ruta de la tienda (/tienda), un ancla (#contacto) o una dirección completa (https://…)."):
    return {"name": name, "label": label, "type": "link", "max_length": 300, "help": help}


def image(name, label, help=""):
    return {"name": name, "label": label, "type": "image", "help": help}


def video(name, label, help="Sube un MP4/WebM (máx. 50 MB) o pega un enlace de YouTube o Vimeo."):
    return {"name": name, "label": label, "type": "video", "help": help}


def select(name, label, options):
    return {"name": name, "label": label, "type": "select", "options": [{"value": k, "label": v} for k, v in options.items()]}


def items(name, label, fields, max_items, item_label="Elemento"):
    return {"name": name, "label": label, "type": "list", "fields": fields, "max_items": max_items, "item_label": item_label}


SECTIONS = [
    {
        "key": "hero",
        "title": "Portada",
        "nav_label": None,
        "help": "Lo primero que ve el visitante: mensaje principal, botones e indicadores.",
        "fields": [
            text("eyebrow", "Texto pequeño superior", 80),
            text("title", "Título principal", 140),
            textarea("subtitle", "Subtítulo", 320),
            text("primary_label", "Botón principal (texto)", 40),
            link("primary_link", "Botón principal (enlace)"),
            text("secondary_label", "Botón secundario (texto)", 40),
            link("secondary_link", "Botón secundario (enlace)"),
            image("image", "Imagen de fondo", "Horizontal, de preferencia 1920×1000 px o más."),
            video("video", "Video de fondo (opcional)", "Solo archivo MP4/WebM (no enlaces). Se reproduce sin sonido y en bucle; si lo pones, tiene prioridad sobre la imagen."),
            items("stats", "Indicadores", [text("value", "Cifra o dato", 24), text("label", "Descripción", 60)], 4, "Indicador"),
        ],
    },
    {
        "key": "lines",
        "title": "Líneas de producto",
        "nav_label": "Catálogo",
        "help": "Tarjetas con las categorías o líneas que manejas. Cada una puede llevar a una parte de la tienda.",
        "fields": [
            text("title", "Título", 100),
            textarea("subtitle", "Subtítulo", 240),
            items("items", "Tarjetas", [
                text("title", "Nombre", 60),
                textarea("description", "Descripción", 180),
                image("image", "Imagen"),
                link("link", "Enlace"),
            ], 8, "Tarjeta"),
        ],
    },
    {
        "key": "differentials",
        "title": "Por qué elegirnos",
        "nav_label": "Nosotros",
        "help": "Diferenciales y confianza de la marca.",
        "fields": [
            text("title", "Título", 100),
            textarea("subtitle", "Subtítulo", 240),
            items("items", "Diferenciales", [
                select("icon", "Ícono", ICONS),
                text("title", "Título", 60),
                textarea("description", "Descripción", 220),
            ], 6, "Diferencial"),
            image("image", "Imagen lateral (opcional)", "Por ejemplo, tu flotilla o tu almacén."),
        ],
    },
    {
        "key": "video",
        "title": "Video institucional",
        "nav_label": None,
        "help": "Un video para presentar la empresa (oculta por defecto hasta que subas uno).",
        "fields": [
            text("title", "Título", 100),
            textarea("subtitle", "Subtítulo", 240),
            video("video", "Video"),
            image("poster", "Imagen de portada del video (opcional)"),
        ],
    },
    {
        "key": "how",
        "title": "Cómo funciona",
        "nav_label": "Cómo comprar",
        "help": "Pasos para empezar a comprar o pedir.",
        "fields": [
            text("title", "Título", 100),
            textarea("subtitle", "Subtítulo", 240),
            items("steps", "Pasos", [text("title", "Título", 60), textarea("description", "Descripción", 220)], 6, "Paso"),
        ],
    },
    {
        "key": "coverage",
        "title": "Cobertura",
        "nav_label": "Cobertura",
        "help": "Zonas o ciudades donde entregas.",
        "fields": [
            text("title", "Título", 100),
            textarea("subtitle", "Subtítulo", 240),
            items("zones", "Zonas", [text("name", "Zona", 60), text("detail", "Detalle (opcional)", 120)], 12, "Zona"),
            image("image", "Imagen (opcional)", "Por ejemplo, un mapa o tu flotilla."),
        ],
    },
    {
        "key": "contact",
        "title": "Contacto",
        "nav_label": "Contacto",
        "help": "El teléfono, WhatsApp, correo, dirección y redes se toman de Configuración > Información de la tienda.",
        "fields": [
            text("title", "Título", 100),
            textarea("subtitle", "Subtítulo", 240),
            textarea("hours", "Horario de atención", 200, "Una línea por renglón."),
        ],
    },
    {
        "key": "cta",
        "title": "Llamado final",
        "nav_label": None,
        "help": "Banda final con un botón para invitar a comprar o contactar.",
        "fields": [
            text("title", "Título", 120),
            textarea("text", "Texto", 240),
            text("button_label", "Botón (texto)", 40),
            link("button_link", "Botón (enlace)"),
        ],
    },
]

BY_KEY = {s["key"]: s for s in SECTIONS}
KEYS = [s["key"] for s in SECTIONS]
