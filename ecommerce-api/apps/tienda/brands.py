"""Presets de marca: aspecto completo de un cliente (colores, tipografías, logos).

Cada preset vive aquí y en `brands/<nombre>/` (logo.png, logo_dark.png, favicon.png). Se aplica con
`python manage.py apply_brand <nombre> [--lock]`. Para un cliente nuevo: agrega su preset y su carpeta.
"""
from pathlib import Path

ASSETS = Path(__file__).resolve().parent / "brands"

PRESETS = {
    "jhon_grand": {
        "fields": {
            "name": "Jhon Grand",
            "slogan": "Distribución Médica y Farmacéutica",
            "description": "Distribución médica y farmacéutica para farmacias, hospitales y clínicas.",
            "primary_color": "#1B1C4B",     # Azul Índigo Profundo
            "secondary_color": "#D4AF37",   # Oro Energético (acento)
            "background_color": "#F8F9FA",  # Blanco Médico
            "text_color": "#0D0E13",        # Negro Carbono (también fondo del encabezado y pie)
            "theme_mode": "light",
            "font_family": "Montserrat",
            "heading_font": "Cinzel",
            "header_style": "dark",
            "button_radius": 6,
        },
        # campo del modelo -> archivo dentro de brands/jhon_grand/
        "images": {"logo": "logo.png", "logo_dark": "logo_dark.png", "favicon": "favicon.png"},
    },
}


def apply_brand(config, name, lock=None):
    """Aplica el preset a la configuración. `lock`: True/False fija el candado; None lo deja como está."""
    preset = PRESETS[name]
    for field, value in preset["fields"].items():
        setattr(config, field, value)
    for field, filename in preset["images"].items():
        path = ASSETS / name / filename
        current = getattr(config, field)
        if current:
            current.delete(save=False)
        with path.open("rb") as fh:
            from django.core.files import File

            getattr(config, field).save(f"{name}_{filename}", File(fh), save=False)
    if lock is not None:
        config.brand_locked = lock
    config.save()
    return config
