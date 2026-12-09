"""Contenido inicial de cada sección (neutro). Cada marca puede traer el suyo en brands.py."""

DEFAULTS = {
    "hero": {
        "enabled": True,
        "data": {
            "eyebrow": "Bienvenido",
            "title": "Todo lo que necesitas, en un solo lugar",
            "subtitle": "Conoce nuestro catálogo y haz tu pedido en línea de forma rápida y segura.",
            "primary_label": "Ir a la tienda", "primary_link": "/tienda",
            "secondary_label": "Contactar", "secondary_link": "#contacto",
            "image": None, "video": None,
            "stats": [],
        },
    },
    "lines": {
        "enabled": True,
        "data": {
            "title": "Nuestro catálogo", "subtitle": "Explora las líneas de producto disponibles.",
            "items": [],
        },
    },
    "differentials": {
        "enabled": True,
        "data": {
            "title": "Por qué elegirnos", "subtitle": "",
            "items": [
                {"icon": "verified", "title": "Calidad garantizada", "description": "Productos originales con respaldo."},
                {"icon": "truck", "title": "Entregas confiables", "description": "Logística pensada para llegar a tiempo."},
                {"icon": "support", "title": "Atención cercana", "description": "Un equipo listo para ayudarte."},
            ],
            "image": None,
        },
    },
    "video": {"enabled": False, "data": {"title": "Conócenos", "subtitle": "", "video": None, "poster": None}},
    "how": {
        "enabled": True,
        "data": {
            "title": "Cómo funciona", "subtitle": "",
            "steps": [
                {"title": "Explora", "description": "Revisa el catálogo y arma tu pedido."},
                {"title": "Confirma", "description": "Validamos tu pedido y lo preparamos."},
                {"title": "Recibe", "description": "Lo entregamos o lo recoges."},
            ],
        },
    },
    "coverage": {"enabled": False, "data": {"title": "Cobertura", "subtitle": "", "zones": [], "image": None}},
    "contact": {"enabled": True, "data": {"title": "Contáctanos", "subtitle": "Estamos para ayudarte.", "hours": ""}},
    "cta": {
        "enabled": True,
        "data": {"title": "¿Listo para empezar?", "text": "Entra a la tienda y haz tu primer pedido.", "button_label": "Ir a la tienda", "button_link": "/tienda"},
    },
}
