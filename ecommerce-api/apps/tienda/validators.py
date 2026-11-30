from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator
from django.utils.deconstruct import deconstructible

hex_color_validator = RegexValidator(
    regex=r"^#[0-9A-Fa-f]{6}$",
    message="Escribe un color en formato hexadecimal, por ejemplo #1976D2.",
)


@deconstructible
class MaxFileSize:
    """Limita el peso de un archivo subido (en megabytes)."""

    def __init__(self, megabytes):
        self.megabytes = megabytes

    def __call__(self, file):
        if file.size > self.megabytes * 1024 * 1024:
            raise ValidationError(
                f"El archivo pesa demasiado. El máximo permitido es {self.megabytes} MB."
            )

    def __eq__(self, other):
        return isinstance(other, MaxFileSize) and self.megabytes == other.megabytes
