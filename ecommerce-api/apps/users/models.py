import uuid

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.core.validators import RegexValidator
from django.db import models, transaction

from apps.core.models import TimeStampedModel

from .managers import UserManager

phone_validator = RegexValidator(
    regex=r"^\+?[0-9 ()-]{7,20}$",
    message="Escribe un teléfono válido (solo números, espacios, + ( ) -).",
)


class User(AbstractBaseUser, PermissionsMixin, TimeStampedModel):
    """Cuenta única para cualquier persona del sistema.

    Qué puede hacer cada quien lo definen los roles (Grupos de Django).
    Los datos propios de cada tipo de persona viven en perfiles aparte.
    """

    email = models.EmailField("correo electrónico", unique=True)
    first_name = models.CharField("nombre(s)", max_length=150, blank=True)
    last_name = models.CharField("apellidos", max_length=150, blank=True)
    phone = models.CharField(
        "teléfono", max_length=20, blank=True, validators=[phone_validator]
    )
    # Borrado lógico: nunca se borran usuarios, se desactivan.
    is_active = models.BooleanField("activo", default=True)
    # is_staff = acceso al admin de Django (solo para ti como dueño de la plataforma).
    # El personal de la tienda entra a su propio panel, no al admin de Django.
    is_staff = models.BooleanField("acceso al admin de Django", default=False)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    class Meta:
        verbose_name = "usuario"
        verbose_name_plural = "usuarios"
        ordering = ["email"]

    def __str__(self):
        return self.email

    def save(self, *args, **kwargs):
        self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    def get_full_name(self):
        return self.full_name or self.email

    def get_short_name(self):
        return self.first_name or self.email

    @property
    def role_names(self):
        return list(self.groups.values_list("name", flat=True))

    def has_role(self, role):
        return self.groups.filter(name=role).exists()


CREDIT_TERMS = (15, 30, 60)
CREDIT_CHOICES = [(0, "Sin crédito")] + [(d, f"{d} días") for d in CREDIT_TERMS]


def credit_options(credit_days: int) -> list[int]:
    """Plazo que el cliente puede usar: exactamente el autorizado por el administrador (vacío = sin crédito)."""
    return [credit_days] if credit_days in CREDIT_TERMS else []


ESTABLISHMENT_CHOICES = [
    ("farmacia", "Farmacia"), ("hospital", "Hospital o clínica"), ("consultorio", "Consultorio"),
    ("laboratorio", "Laboratorio"), ("distribuidor", "Distribuidor"), ("otro", "Otro"),
]

DOCUMENT_KINDS = [
    ("constancia_fiscal", "Constancia de situación fiscal"),
    ("comprobante_domicilio", "Comprobante de domicilio"),
    ("identificacion", "Identificación oficial"),
    ("aviso_apertura", "Aviso de apertura"),
    ("aviso_funcionamiento", "Aviso de funcionamiento o licencia sanitaria"),
]
DOCUMENT_GROUPS = {"fiscal": DOCUMENT_KINDS[:3], "sanitario": DOCUMENT_KINDS[3:]}

def private_storage():
    """Callable: la ruta no queda escrita en las migraciones."""
    return FileSystemStorage(location=str(settings.PRIVATE_ROOT), base_url=None)


def document_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"clientes/{instance.profile_id}/{instance.kind}-{uuid.uuid4().hex[:10]}.{ext}"


class CustomerProfile(TimeStampedModel):
    """Datos propios de quien compra."""

    class Approval(models.TextChoices):
        PENDING = "pending", "Pendiente"
        APPROVED = "approved", "Aprobada"
        REJECTED = "rejected", "Rechazada"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="customer_profile",
        verbose_name="usuario",
    )
    birth_date = models.DateField("fecha de nacimiento", null=True, blank=True)
    accepts_marketing = models.BooleanField("acepta promociones", default=False)
    credit_days = models.PositiveSmallIntegerField(
        "días de crédito", default=0, choices=CREDIT_CHOICES,
        help_text="Plazo exacto que el administrador le autoriza: 15, 30 o 60 días. 0 = sin crédito.",
    )

    # Alta B2B: la cuenta pública nace «pendiente» hasta que el personal revise sus documentos.
    approval_status = models.CharField(
        "estado de la solicitud", max_length=10, choices=Approval.choices, default=Approval.APPROVED, db_index=True,
        help_text="Pendiente = en revisión; solo aprobados (con correo verificado) pueden comprar.",
    )
    rejection_reason = models.TextField("motivo del rechazo", blank=True)
    business_name = models.CharField("razón social", max_length=200, blank=True)
    tax_id = models.CharField("RFC", max_length=13, blank=True)
    establishment_type = models.CharField("tipo de establecimiento", max_length=20, blank=True, choices=ESTABLISHMENT_CHOICES)
    submitted_at = models.DateTimeField("solicitud enviada", null=True, blank=True)
    reviewed_at = models.DateTimeField("revisada el", null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="reviewed_customers", verbose_name="revisada por",
    )
    email_verified_at = models.DateTimeField("correo verificado", null=True, blank=True)

    @property
    def can_buy(self) -> bool:
        return self.approval_status == self.Approval.APPROVED and self.email_verified_at is not None

    class Meta:
        verbose_name = "perfil de cliente"
        verbose_name_plural = "perfiles de clientes"

    def __str__(self):
        return f"Cliente: {self.user.email}"


class Address(TimeStampedModel):
    """Dirección de entrega de un cliente.

    Los pedidos guardarán una COPIA de la dirección al comprar, así que editar o
    desactivar una dirección aquí no altera pedidos anteriores.
    """

    customer = models.ForeignKey(
        CustomerProfile,
        on_delete=models.CASCADE,
        related_name="addresses",
        verbose_name="cliente",
    )
    label = models.CharField("etiqueta", max_length=50, help_text="Casa, Trabajo...")
    recipient_name = models.CharField("quién recibe", max_length=150)
    phone = models.CharField(
        "teléfono de contacto", max_length=20, validators=[phone_validator]
    )
    street = models.CharField("calle", max_length=200)
    exterior_number = models.CharField("número exterior", max_length=20)
    interior_number = models.CharField("número interior", max_length=20, blank=True)
    neighborhood = models.CharField("colonia", max_length=120)
    city = models.CharField("ciudad o municipio", max_length=120)
    state = models.CharField("estado", max_length=120)
    postal_code = models.CharField("código postal", max_length=10)
    country = models.CharField("país", max_length=2, default="MX")
    references = models.CharField(
        "referencias", max_length=255, blank=True, help_text="Entre calles, color de la casa..."
    )
    # Coordenadas opcionales: sirven para la app de transportistas.
    latitude = models.DecimalField(
        "latitud", max_digits=9, decimal_places=6, null=True, blank=True
    )
    longitude = models.DecimalField(
        "longitud", max_digits=9, decimal_places=6, null=True, blank=True
    )
    is_default = models.BooleanField("dirección principal", default=False)
    is_active = models.BooleanField("activa", default=True)

    class Meta:
        verbose_name = "dirección"
        verbose_name_plural = "direcciones"
        ordering = ["-is_default", "-created_at"]
        constraints = [
            # A nivel de base de datos: máximo UNA dirección principal por cliente.
            models.UniqueConstraint(
                fields=["customer"],
                condition=models.Q(is_default=True),
                name="unique_default_address_per_customer",
            )
        ]

    def __str__(self):
        return f"{self.label}: {self.street} {self.exterior_number}, {self.neighborhood}"

    def save(self, *args, **kwargs):
        with transaction.atomic():
            others = Address.objects.filter(
                customer=self.customer, is_default=True
            ).exclude(pk=self.pk)
            if not self.is_active:
                self.is_default = False
            elif not self.is_default and not others.exists():
                # La primera dirección activa del cliente queda como principal.
                self.is_default = True
            if self.is_default:
                others.update(is_default=False)
            super().save(*args, **kwargs)


class CourierProfile(TimeStampedModel):
    """Datos propios de quien reparte (app de transportistas)."""

    class VehicleType(models.TextChoices):
        ON_FOOT = "on_foot", "A pie"
        BICYCLE = "bicycle", "Bicicleta"
        MOTORCYCLE = "motorcycle", "Motocicleta"
        CAR = "car", "Automóvil"
        VAN = "van", "Camioneta"

    class Status(models.TextChoices):
        AVAILABLE = "available", "Disponible"
        BUSY = "busy", "Ocupado"
        OFFLINE = "offline", "Fuera de servicio"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="courier_profile",
        verbose_name="usuario",
    )
    vehicle_type = models.CharField(
        "tipo de vehículo",
        max_length=20,
        choices=VehicleType.choices,
        default=VehicleType.MOTORCYCLE,
    )
    vehicle_plate = models.CharField("placas", max_length=15, blank=True)
    license_number = models.CharField("número de licencia", max_length=40, blank=True)
    zone = models.CharField("zona de reparto", max_length=120, blank=True)
    status = models.CharField(
        "estado", max_length=20, choices=Status.choices, default=Status.OFFLINE
    )
    last_latitude = models.DecimalField(
        "última latitud", max_digits=9, decimal_places=6, null=True, blank=True
    )
    last_longitude = models.DecimalField(
        "última longitud", max_digits=9, decimal_places=6, null=True, blank=True
    )
    last_location_at = models.DateTimeField("última ubicación", null=True, blank=True)

    class Meta:
        verbose_name = "perfil de transportista"
        verbose_name_plural = "perfiles de transportistas"

    def __str__(self):
        return f"Transportista: {self.user.email}"


class CustomerDocument(TimeStampedModel):
    """Documento fiscal o sanitario del cliente. Vive en almacenamiento PRIVADO (nunca en /media)."""

    profile = models.ForeignKey(CustomerProfile, on_delete=models.CASCADE, related_name="documents", verbose_name="cliente")
    kind = models.CharField("tipo", max_length=30, choices=DOCUMENT_KINDS)
    file = models.FileField("archivo", upload_to=document_path, storage=private_storage, max_length=255)
    original_name = models.CharField("nombre original", max_length=200)
    content_type = models.CharField("tipo de archivo", max_length=60)
    size = models.PositiveIntegerField("tamaño (bytes)")

    class Meta:
        verbose_name = "documento de cliente"
        verbose_name_plural = "documentos de clientes"
        constraints = [models.UniqueConstraint(fields=["profile", "kind"], name="one_document_per_kind")]

    def __str__(self):
        return f"{self.get_kind_display()} · {self.profile}"
