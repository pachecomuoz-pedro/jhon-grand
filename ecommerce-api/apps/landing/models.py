import uuid

from django.core.validators import FileExtensionValidator
from django.db import models

from apps.core.models import TimeStampedModel


def asset_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"landing/{uuid.uuid4().hex}.{ext}"


class LandingSection(TimeStampedModel):
    """Contenido de una sección. Si no hay fila, se usa el contenido por defecto (defaults.py)."""

    key = models.CharField("sección", max_length=30, unique=True)
    enabled = models.BooleanField("visible", default=True)
    order = models.PositiveSmallIntegerField("orden", default=0)
    data = models.JSONField("contenido", default=dict, blank=True)

    class Meta:
        verbose_name = "sección de la página de inicio"
        verbose_name_plural = "secciones de la página de inicio"
        ordering = ("order", "id")

    def __str__(self):
        return self.key


class LandingAsset(TimeStampedModel):
    """Imagen o video subido desde el panel para usarse en la landing."""

    class Kind(models.TextChoices):
        IMAGE = "image", "Imagen"
        VIDEO = "video", "Video"

    file = models.FileField("archivo", upload_to=asset_path, validators=[
        FileExtensionValidator(["jpg", "jpeg", "png", "webp", "gif", "mp4", "webm"]),
    ])
    kind = models.CharField("tipo", max_length=10, choices=Kind.choices)
    original_name = models.CharField("nombre original", max_length=200, blank=True)
    size = models.PositiveIntegerField("tamaño (bytes)", default=0)

    class Meta:
        verbose_name = "archivo de la página de inicio"
        verbose_name_plural = "archivos de la página de inicio"
        ordering = ("-id",)

    def __str__(self):
        return self.original_name or self.file.name
