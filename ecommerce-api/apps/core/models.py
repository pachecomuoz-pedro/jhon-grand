from django.db import models


class TimeStampedModel(models.Model):
    """Modelo base abstracto: fecha de creación y de última modificación.

    Todas las tablas del proyecto deben heredar de aquí.
    """

    created_at = models.DateTimeField("creado", auto_now_add=True)
    updated_at = models.DateTimeField("actualizado", auto_now=True)

    class Meta:
        abstract = True
