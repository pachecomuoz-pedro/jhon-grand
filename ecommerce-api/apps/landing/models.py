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
    file_small = models.FileField("versión pequeña (640 px)", upload_to=asset_path, blank=True)
    original_name = models.CharField("nombre original", max_length=200, blank=True)
    size = models.PositiveIntegerField("tamaño (bytes)", default=0)

    class Meta:
        verbose_name = "archivo de la página de inicio"
        verbose_name_plural = "archivos de la página de inicio"
        ordering = ("-id",)

    def __str__(self):
        return self.original_name or self.file.name

    def optimize(self, source=None):
        """Convierte la imagen a WebP (grande ≤1600 px y pequeña de 640 px). Los GIF y videos no se tocan."""
        from apps.core.images import OPTIMIZABLE, to_webp

        if self.kind != self.Kind.IMAGE or self.file.name.rsplit(".", 1)[-1].lower() not in OPTIMIZABLE:
            return
        big, _ = to_webp(source or self.file.path, max_side=1600, quality=78, target_kb=220)
        small, _ = to_webp(source or self.file.path, max_side=640, quality=76, target_kb=60)
        old = [f for f in (self.file.name, self.file_small.name) if f]
        stem = uuid.uuid4().hex
        self.file.save(f"{stem}.webp", big, save=False)
        self.file_small.save(f"{stem}-640.webp", small, save=False)
        self.size = big.size
        self.save()
        for name in old:
            self.file.storage.delete(name)
