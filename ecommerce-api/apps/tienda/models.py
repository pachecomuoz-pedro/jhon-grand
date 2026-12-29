from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models
from django.utils import timezone

from apps.core.models import TimeStampedModel

from .validators import MaxFileSize, hex_color_validator


class ConfiguracionTienda(TimeStampedModel):
    """Configuración de la tienda. Existe UNA sola fila por base de datos.

    Como cada tienda tiene su propia base de datos, esta fila ES la tienda:
    nombre, marca, tema visual y módulos activados. El front la lee por la API
    pública y construye el tema de MUI con estos valores.

    Para obtenerla usa siempre `ConfiguracionTienda.load()`.
    """

    SINGLETON_PK = 1

    # Clave fija (no autoincremental): MariaDB no permite un CHECK sobre una columna AUTO_INCREMENT,
    # y esta tabla solo puede tener la fila con id = 1.
    id = models.PositiveSmallIntegerField(primary_key=True, default=SINGLETON_PK, editable=False)

    class Fuente(models.TextChoices):
        ROBOTO = "Roboto", "Roboto"
        INTER = "Inter", "Inter"
        POPPINS = "Poppins", "Poppins"
        MONTSERRAT = "Montserrat", "Montserrat"
        OPEN_SANS = "Open Sans", "Open Sans"
        LATO = "Lato", "Lato"
        NUNITO = "Nunito", "Nunito"
        CINZEL = "Cinzel", "Cinzel"

    class EstiloEncabezado(models.TextChoices):
        CLARO = "light", "Claro"
        OSCURO = "dark", "Oscuro (usa el color del texto como fondo)"

    class Modo(models.TextChoices):
        CLARO = "light", "Claro"
        OSCURO = "dark", "Oscuro"

    class Moneda(models.TextChoices):
        MXN = "MXN", "Peso mexicano (MXN)"
        USD = "USD", "Dólar estadounidense (USD)"

    # --- Identidad ---------------------------------------------------------
    name = models.CharField("nombre de la tienda", max_length=100, default="Mi tienda")
    slogan = models.CharField("eslogan", max_length=160, blank=True)
    description = models.TextField(
        "descripción", blank=True, help_text="Se usa en el pie de página y en Google."
    )
    logo = models.ImageField(
        "logo",
        upload_to="tienda/logo/",
        blank=True,
        validators=[MaxFileSize(2)],
        help_text="PNG o SVG con fondo transparente. Máximo 2 MB.",
    )
    logo_dark = models.ImageField(
        "logo para fondos oscuros",
        upload_to="tienda/logo/",
        blank=True,
        validators=[MaxFileSize(2)],
        help_text="Se usa en el encabezado y el pie cuando son oscuros. Si falta, se usa el logo normal.",
    )
    favicon = models.ImageField(
        "ícono de la pestaña (favicon)",
        upload_to="tienda/favicon/",
        blank=True,
        validators=[MaxFileSize(1)],
        help_text="Imagen cuadrada, de preferencia 64x64 px. Máximo 1 MB.",
    )

    # --- SEO (títulos y descripciones para Google y redes) -----------------
    seo_home_title = models.CharField("título de la página de inicio", max_length=70, blank=True)
    seo_home_description = models.CharField("descripción de la página de inicio", max_length=200, blank=True)
    seo_catalog_title = models.CharField("título del catálogo", max_length=70, blank=True)
    seo_catalog_description = models.CharField("descripción del catálogo", max_length=200, blank=True)
    seo_category_suffix = models.CharField(
        "complemento del título de categorías", max_length=80, blank=True,
        help_text="Ejemplo: «para farmacias y hospitales» → «Antibióticos para farmacias y hospitales | Tienda».",
    )
    seo_image = models.ImageField(
        "imagen para compartir", upload_to="tienda/seo/", blank=True, validators=[MaxFileSize(5)],
        help_text="Se recorta a 1200×630 px. Es la que aparece al compartir el enlace en WhatsApp, Facebook, etc.",
    )
    analytics_id = models.CharField(
        "ID de medición de Google Analytics", max_length=20, blank=True,
        validators=[RegexValidator(r"^G-[A-Z0-9]{4,12}$", "Debe verse como G-XXXXXXXXXX.")],
        help_text="Déjalo vacío para no medir nada. Formato G-XXXXXXXXXX (GA4 → Administrar → Flujos de datos).",
    )
    search_console_token = models.CharField(
        "código de verificación de Search Console", max_length=100, blank=True,
        help_text="Solo el valor del meta google-site-verification (el texto de «content»).",
    )
    business_hours = models.CharField("horario de atención", max_length=120, blank=True, help_text="Ejemplo: Lunes a viernes de 9:00 a 18:00.")
    service_area = models.CharField("zona de servicio", max_length=160, blank=True, help_text="Ejemplo: Ciudad de México y área metropolitana.")

    # --- Contacto ----------------------------------------------------------
    contact_email = models.EmailField("correo de contacto", blank=True)
    contact_phone = models.CharField("teléfono", max_length=20, blank=True)
    whatsapp = models.CharField(
        "WhatsApp", max_length=20, blank=True, help_text="Con lada, solo números."
    )
    address = models.CharField("dirección del negocio", max_length=255, blank=True)

    # --- Redes sociales ----------------------------------------------------
    facebook_url = models.URLField("Facebook", blank=True)
    instagram_url = models.URLField("Instagram", blank=True)
    tiktok_url = models.URLField("TikTok", blank=True)

    # --- Tema visual (se traduce a ThemeProvider de MUI) --------------------
    primary_color = models.CharField(
        "color principal", max_length=7, default="#1976D2", validators=[hex_color_validator]
    )
    secondary_color = models.CharField(
        "color secundario", max_length=7, default="#9C27B0", validators=[hex_color_validator]
    )
    background_color = models.CharField(
        "color de fondo", max_length=7, default="#FFFFFF", validators=[hex_color_validator]
    )
    text_color = models.CharField(
        "color del texto", max_length=7, default="#212121", validators=[hex_color_validator]
    )
    theme_mode = models.CharField(
        "modo", max_length=5, choices=Modo.choices, default=Modo.CLARO
    )
    font_family = models.CharField(
        "tipografía", max_length=30, choices=Fuente.choices, default=Fuente.ROBOTO
    )
    heading_font = models.CharField(
        "tipografía de titulares", max_length=30, choices=Fuente.choices, blank=True,
        help_text="Vacío = la misma que el texto.",
    )
    header_style = models.CharField(
        "encabezado y pie", max_length=5, choices=EstiloEncabezado.choices, default=EstiloEncabezado.CLARO,
    )
    brand_locked = models.BooleanField(
        "marca bloqueada", default=False,
        help_text="El dueño ya no puede cambiar colores, tipografías ni estilo desde el panel; solo se cambian aquí.",
    )
    button_radius = models.PositiveSmallIntegerField(
        "redondez de botones (px)",
        default=8,
        validators=[MaxValueValidator(32)],
        help_text="0 = botones cuadrados, 32 = muy redondos.",
    )

    # --- Regional ----------------------------------------------------------
    currency = models.CharField(
        "moneda", max_length=3, choices=Moneda.choices, default=Moneda.MXN
    )

    # --- Envío y pedidos -----------------------------------------------------
    shipping_flat_rate = models.DecimalField(
        "costo de envío", max_digits=8, decimal_places=2, default=0,
        validators=[MinValueValidator(0)], help_text="Tarifa fija por envío a domicilio.",
    )
    free_shipping_threshold = models.DecimalField(
        "envío gratis desde", max_digits=10, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0)], help_text="Vacío = nunca es gratis.",
    )
    min_order_amount = models.DecimalField(
        "pedido mínimo", max_digits=10, decimal_places=2, default=0,
        validators=[MinValueValidator(0)],
    )

    low_stock_threshold = models.PositiveIntegerField(
        "aviso de poco stock", default=5, validators=[MaxValueValidator(100000)],
        help_text="Cuando una variante llega a esta cantidad o menos se avisa al personal. 0 = solo avisar al agotarse.",
    )

    # --- Módulos (se activan o desactivan sin tocar código) ------------------
    enable_reviews = models.BooleanField("reseñas de productos", default=False)
    enable_coupons = models.BooleanField("cupones de descuento", default=False)
    enable_guest_checkout = models.BooleanField(
        "comprar sin crear cuenta", default=False
    )
    enable_delivery = models.BooleanField("envío a domicilio", default=True)
    enable_pickup = models.BooleanField("recoger en tienda", default=False)
    enable_abandoned_cart = models.BooleanField(
        "recordatorio de carrito abandonado", default=False,
        help_text="Envía un correo a quien dejó productos en el carrito y aceptó recibir promociones.",
    )
    abandoned_cart_hours = models.PositiveIntegerField(
        "horas de espera para el recordatorio", default=24,
        validators=[MinValueValidator(1), MaxValueValidator(720)],
    )
    maintenance_mode = models.BooleanField(
        "modo mantenimiento",
        default=False,
        help_text="Si se activa, el front muestra un aviso en lugar de la tienda.",
    )

    require_customer_approval = models.BooleanField(
        "aprobar clientes nuevos",
        default=False,
        help_text="Tienda B2B: quien se registra queda «pendiente», sube sus documentos y solo compra cuando el personal lo aprueba.",
    )

    class Meta:
        verbose_name = "configuración de la tienda"
        verbose_name_plural = "configuración de la tienda"
        constraints = [
            # La base de datos misma impide tener una segunda fila.
            models.CheckConstraint(
                condition=models.Q(id=1), name="configuracion_tienda_fila_unica"
            )
        ]

    def __str__(self):
        return self.name

    @classmethod
    def load(cls):
        """Devuelve la configuración de la tienda; la crea con valores por defecto si falta."""
        obj, _ = cls.objects.get_or_create(pk=cls.SINGLETON_PK)
        return obj

    def save(self, *args, **kwargs):
        self.pk = self.SINGLETON_PK
        for field in ("primary_color", "secondary_color", "background_color", "text_color"):
            setattr(self, field, getattr(self, field).upper())
        if self._state.adding:
            # Una instancia nueva siempre INSERTA. Si la fila ya existe, la base de datos
            # lo rechaza con IntegrityError en lugar de pisar la configuración actual.
            # Para editarla, usa ConfiguracionTienda.load().
            kwargs.setdefault("force_insert", True)
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("La configuración de la tienda no se puede eliminar.")


class BannerQuerySet(models.QuerySet):
    def visibles(self):
        """Banners activos y dentro de su rango de fechas (si lo tienen)."""
        now = timezone.now()
        return (
            self.filter(is_active=True)
            .filter(models.Q(starts_at__isnull=True) | models.Q(starts_at__lte=now))
            .filter(models.Q(ends_at__isnull=True) | models.Q(ends_at__gte=now))
        )


class Banner(TimeStampedModel):
    """Imagen promocional del inicio de la tienda."""

    title = models.CharField("título", max_length=120, blank=True)
    subtitle = models.CharField("subtítulo", max_length=200, blank=True)
    image = models.ImageField(
        "imagen",
        upload_to="tienda/banners/",
        validators=[MaxFileSize(5)],
        help_text="Recomendado: 1920x700 px. Máximo 5 MB.",
    )
    mobile_image = models.ImageField(
        "imagen para celular",
        upload_to="tienda/banners/",
        blank=True,
        validators=[MaxFileSize(5)],
        help_text="Opcional. Si se deja vacía se usa la imagen principal.",
    )
    link_url = models.CharField(
        "enlace", max_length=300, blank=True, help_text="Ruta o URL a la que lleva el banner."
    )
    button_text = models.CharField("texto del botón", max_length=40, blank=True)
    order = models.PositiveSmallIntegerField("orden", default=0)
    is_active = models.BooleanField("activo", default=True)
    starts_at = models.DateTimeField("visible desde", null=True, blank=True)
    ends_at = models.DateTimeField("visible hasta", null=True, blank=True)

    objects = BannerQuerySet.as_manager()

    class Meta:
        verbose_name = "banner"
        verbose_name_plural = "banners"
        ordering = ["order", "-created_at"]

    def __str__(self):
        return self.title or f"Banner {self.pk}"


LEGAL_TEMPLATES = {
    "aviso-de-privacidad": (
        "Aviso de privacidad",
        "## Identidad y domicilio del responsable\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Datos personales que se recaban\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Finalidades del tratamiento\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Transferencias de datos\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Derechos ARCO y cómo ejercerlos\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Cambios a este aviso\n\n[Pegar aquí el texto del cliente]",
    ),
    "terminos-y-condiciones": (
        "Términos y condiciones",
        "## Aceptación de los términos\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Registro, validación de cuentas y compras\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Precios, pagos y crédito\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Entregas y devoluciones\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Productos de control sanitario\n\n[Pegar aquí el texto del cliente]\n\n"
        "## Contacto\n\n[Pegar aquí el texto del cliente]",
    ),
}


class LegalPage(TimeStampedModel):
    """Página legal editable desde el panel (aviso de privacidad, términos). El texto lo aporta el cliente.

    Formato del cuerpo: párrafos separados por una línea en blanco; una línea que empieza con «## » es un subtítulo.
    """

    slug = models.SlugField("dirección", unique=True, choices=[(k, v[0]) for k, v in LEGAL_TEMPLATES.items()])
    title = models.CharField("título", max_length=120)
    body = models.TextField("texto", blank=True)

    class Meta:
        verbose_name = "página legal"
        verbose_name_plural = "páginas legales"
        ordering = ["slug"]

    def __str__(self):
        return self.title

    @property
    def is_template(self) -> bool:
        """Sigue con los marcadores «[Pegar aquí…]»: aún no tiene el texto del cliente."""
        return not self.body.strip() or "[Pegar aquí" in self.body

    @classmethod
    def ensure_defaults(cls):
        for slug, (title, body) in LEGAL_TEMPLATES.items():
            cls.objects.get_or_create(slug=slug, defaults={"title": title, "body": body})
