"""Contenido de la landing por marca (se aplica con `apply_brand <marca>`)."""
from .models import LandingSection
from .schema import KEYS

CONTENT = {
    "jhon_grand": {
        "hero": {
            "eyebrow": "Distribución médica y farmacéutica",
            "title": "Abasto confiable para farmacias, hospitales y clínicas",
            "subtitle": "Medicamentos y material de curación originales, con manejo de red fría y entregas puntuales para tu operación.",
            "primary_label": "Ir a la tienda", "primary_link": "/tienda",
            "secondary_label": "Solicitar alta", "secondary_link": "#contacto",
            "image": None, "video": None,
            "stats": [
                {"value": "Original", "label": "Producto con respaldo del laboratorio"},
                {"value": "Red fría", "label": "Manejo de cadena de frío"},
                {"value": "B2B", "label": "Farmacias, hospitales y clínicas"},
            ],
        },
        "lines": {
            "title": "Líneas de producto",
            "subtitle": "Todo el surtido que tu operación necesita, en un solo proveedor.",
            "items": [
                {"title": "Patente", "description": "Medicamentos de patente de los principales laboratorios.", "image": None, "link": "/categoria/patente"},
                {"title": "Genérico", "description": "Alternativas genéricas con la misma sustancia activa.", "image": None, "link": "/categoria/generico"},
                {"title": "Alta Especialidad", "description": "Tratamientos especializados, incluidos productos de red fría.", "image": None, "link": "/categoria/alta-especialidad"},
                {"title": "OTC", "description": "Medicamentos de venta libre.", "image": None, "link": "/categoria/otc"},
                {"title": "Material de Curación", "description": "Insumos para curación y atención.", "image": None, "link": "/categoria/material-de-curacion"},
                {"title": "Cuidado Personal", "description": "Higiene y cuidado diario.", "image": None, "link": "/categoria/cuidado-personal"},
                {"title": "Bienestar", "description": "Suplementos y productos de bienestar.", "image": None, "link": "/categoria/bienestar"},
            ],
        },
        "differentials": {
            "title": "Por qué elegir Jhon Grand",
            "subtitle": "Respaldo profesional en cada entrega.",
            "items": [
                {"icon": "verified", "title": "Producto original", "description": "Surtido con respaldo de los laboratorios y trazabilidad por lote."},
                {"icon": "cold", "title": "Red fría", "description": "Manejo de cadena de frío para los productos que lo requieren."},
                {"icon": "truck", "title": "Logística y entregas", "description": "Flotilla propia para surtir tus pedidos en tiempo y forma."},
                {"icon": "receipt", "title": "Facturación CFDI", "description": "Documentación fiscal lista para tu administración."},
                {"icon": "support", "title": "Asesoría", "description": "Atención cercana para resolver tus dudas de surtido y pedidos."},
                {"icon": "shield", "title": "Cumplimiento", "description": "Operamos con los estándares que exige el sector salud."},
            ],
            "image": None,
        },
        "how": {
            "title": "Cómo funciona",
            "subtitle": "De tu alta a tu primera entrega.",
            "steps": [
                {"title": "Solicita tu alta", "description": "Registra tu farmacia, hospital o clínica y validamos tus datos."},
                {"title": "Cotiza y ordena", "description": "Consulta el catálogo y arma tu pedido en línea."},
                {"title": "Recibe y factura", "description": "Entregamos en tu domicilio y emitimos tu factura CFDI."},
            ],
        },
        "contact": {"title": "Hablemos", "subtitle": "Solicita tu alta como cliente o resuelve tus dudas con nuestro equipo.", "hours": "Lunes a viernes, 9:00 a 18:00"},
        "cta": {"title": "Abastece tu operación con Jhon Grand", "text": "Entra a la tienda y conoce nuestro catálogo.", "button_label": "Ir a la tienda", "button_link": "/tienda"},
    },
}


def apply_landing(brand: str, overwrite: bool = False) -> int:
    """Carga el contenido de la marca en las secciones que aún no se han personalizado
    (o en todas, con overwrite). Devuelve cuántas secciones escribió."""
    written = 0
    for position, key in enumerate(KEYS):
        content = CONTENT[brand].get(key)
        if content is None:
            continue
        if LandingSection.objects.filter(key=key).exists() and not overwrite:
            continue
        from .defaults import DEFAULTS
        LandingSection.objects.update_or_create(
            key=key,
            defaults={"enabled": DEFAULTS[key]["enabled"], "order": position, "data": {**DEFAULTS[key]["data"], **content}},
        )
        written += 1
    return written
