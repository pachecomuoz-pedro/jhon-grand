"""Optimización de imágenes al subirlas: WebP, tamaño acotado y peso razonable."""
from io import BytesIO

from django.core.files.base import ContentFile
from PIL import Image, ImageOps

OPTIMIZABLE = {"jpg", "jpeg", "png", "webp"}  # los GIF animados se dejan tal cual


def to_webp(source, *, max_side, quality=80, target_kb=None):
    """Devuelve un ContentFile .webp con el lado mayor ≤ `max_side`.

    Corrige la orientación EXIF, conserva la transparencia y, si hay `target_kb`, baja la calidad
    (y al final el tamaño) hasta no pasarse. `source` es un archivo abierto o una ruta.
    """
    with Image.open(source) as im:
        im = ImageOps.exif_transpose(im)
        has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
        im = im.convert("RGBA" if has_alpha else "RGB")
        im.thumbnail((max_side, max_side), Image.LANCZOS)
        q = quality
        while True:
            buf = BytesIO()
            im.save(buf, "WEBP", quality=q, method=6)
            if not target_kb or buf.tell() <= target_kb * 1024:
                break
            if q > 50:
                q -= 8
            elif min(im.size) > 320:
                im = im.resize((int(im.width * 0.85), int(im.height * 0.85)), Image.LANCZOS)
            else:
                break
        return ContentFile(buf.getvalue()), im.size


def cover_jpeg(source, width=1200, height=630, quality=85):
    """Recorta al centro a width×height y devuelve un JPEG (formato que aceptan todas las redes para og:image)."""
    with Image.open(source) as im:
        im = ImageOps.fit(ImageOps.exif_transpose(im).convert("RGB"), (width, height), Image.LANCZOS)
        buf = BytesIO()
        im.save(buf, "JPEG", quality=quality, optimize=True, progressive=True)
        return ContentFile(buf.getvalue())
