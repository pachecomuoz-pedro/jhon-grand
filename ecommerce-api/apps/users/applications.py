"""Alta B2B: solicitud del cliente, documentos privados, aprobación y verificación del correo.

Solo se usa cuando la tienda tiene activado «Aprobar clientes nuevos» (ConfiguracionTienda.require_customer_approval).
"""
import re
from datetime import timedelta

from django.core import signing
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone

from apps.notificaciones.emails import send_branded_email
from apps.tienda.models import ConfiguracionTienda

from .models import DOCUMENT_KINDS, Address, CustomerDocument, CustomerProfile

MAX_DOC_BYTES = 5 * 1024 * 1024
DOC_KIND_KEYS = [k for k, _ in DOCUMENT_KINDS]
DOC_LABELS = dict(DOCUMENT_KINDS)
VERIFY_SALT = "users.verify-email"
VERIFY_MAX_AGE = 30 * 24 * 3600
RFC_RE = re.compile(r"^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$")

# Tipo real del archivo según sus primeros bytes (el nombre y el Content-Type los controla quien sube).
_MAGIC = ((b"%PDF-", "application/pdf", "pdf"), (b"\xff\xd8\xff", "image/jpeg", "jpg"), (b"\x89PNG\r\n\x1a\n", "image/png", "png"))


def validate_document(upload):
    """Devuelve (bytes, content_type, ext). Acepta PDF, JPG o PNG de hasta 5 MB, validado por contenido."""
    if upload.size > MAX_DOC_BYTES:
        raise ValidationError("El archivo pesa más de 5 MB.")
    if upload.size == 0:
        raise ValidationError("El archivo está vacío.")
    data = upload.read()
    upload.seek(0)
    for magic, ctype, ext in _MAGIC:
        if data.startswith(magic):
            return data, ctype, ext
    raise ValidationError("Formato no permitido: sube un PDF, JPG o PNG.")


def normalize_rfc(value):
    value = (value or "").strip().upper().replace(" ", "")
    if not RFC_RE.match(value):
        raise ValidationError("El RFC no es válido (12 o 13 caracteres, sin guiones).")
    return value


def missing_documents(profile):
    have = set(profile.documents.values_list("kind", flat=True))
    return [k for k in DOC_KIND_KEYS if k not in have]


def _store_document(profile, kind, upload):
    data, ctype, ext = validate_document(upload)
    old = CustomerDocument.objects.filter(profile=profile, kind=kind).first()
    name = re.sub(r"[^\w.\- ]", "_", upload.name or f"{kind}.{ext}")[:200]
    doc = CustomerDocument(profile=profile, kind=kind, original_name=name, content_type=ctype, size=len(data))
    doc.file.save(f"{kind}.{ext}", ContentFile(data), save=False)
    with transaction.atomic():
        if old:
            old.file.delete(save=False)
            old.delete()
        doc.save()
    return doc


@transaction.atomic
def submit_application(profile, *, business_name, tax_id, establishment_type, files, address=None, notify=True):
    """Guarda (o reenvía) la solicitud: datos del negocio, documentos y, si viene, la dirección de entrega.

    `files` es {tipo: archivo}. Tras reenviar, la solicitud vuelve a «pendiente».
    """
    profile.business_name = business_name.strip()
    profile.tax_id = tax_id
    profile.establishment_type = establishment_type
    for kind, upload in files.items():
        if upload is not None:
            _store_document(profile, kind, upload)
    if missing := missing_documents(profile):
        raise ValidationError({"documents": [f"Falta: {DOC_LABELS[k]}." for k in missing]})
    profile.approval_status = CustomerProfile.Approval.PENDING
    profile.rejection_reason = ""
    profile.submitted_at = timezone.now()
    profile.reviewed_at = None
    profile.reviewed_by = None
    profile.save()
    if address and not profile.addresses.filter(is_active=True).exists():
        Address.objects.create(customer=profile, is_default=True, **address)
    if notify:
        transaction.on_commit(lambda: notify_received(profile))
    return profile


# --------------------------------------------------------------------------- #
# Correos
# --------------------------------------------------------------------------- #


def notify_received(profile):
    user = profile.user
    send_branded_email(
        user.email, "Recibimos tu solicitud", "Recibimos tu solicitud de alta",
        [
            f"Hola {user.first_name or ''}, gracias por registrarte.".replace("  ", " "),
            "Nuestro equipo va a analizar tu perfil y tus documentos. Mientras tanto, espera nuestra aprobación: "
            "te avisaremos por correo en cuanto esté lista.",
            "Puedes explorar el catálogo, pero las compras se habilitan al aprobar tu cuenta.",
        ],
    )
    to = ConfiguracionTienda.load().contact_email
    send_branded_email(
        to, "Nueva solicitud de alta", "Hay una nueva solicitud de alta",
        [f"{profile.business_name or user.email} ({user.email}) envió su solicitud con documentos para revisión."],
        cta_label="Revisar solicitud", cta_path="/admin/solicitudes",
    )


def make_verify_token(user):
    return signing.dumps({"uid": user.pk, "email": user.email}, salt=VERIFY_SALT)


def notify_approved(profile):
    user = profile.user
    if profile.email_verified_at:
        send_branded_email(
            user.email, "Tu cuenta fue aprobada", "¡Tu cuenta fue aprobada!",
            ["Ya puedes comprar en nuestra tienda con tus precios y condiciones."],
            cta_label="Ir a la tienda", cta_path="/",
        )
        return
    send_branded_email(
        user.email, "Tu cuenta fue aprobada", "¡Tu cuenta fue aprobada!",
        [
            "Revisamos tu perfil y documentos y quedaron aprobados.",
            "Para activar tu cuenta, confirma tu correo con el botón de abajo. Con eso podrás comprar.",
        ],
        cta_label="Confirmar mi correo", cta_path=f"/verificar-correo?token={make_verify_token(user)}",
    )


def notify_rejected(profile):
    send_branded_email(
        profile.user.email, "Necesitamos corregir tu solicitud", "No pudimos aprobar tu solicitud",
        [
            "Revisamos tu perfil y documentos y necesitamos que corrijas lo siguiente:",
            profile.rejection_reason,
            "Puedes actualizar tus datos y volver a enviar tus documentos.",
        ],
        cta_label="Corregir solicitud", cta_path="/solicitud",
    )


# --------------------------------------------------------------------------- #
# Revisión del personal
# --------------------------------------------------------------------------- #


@transaction.atomic
def approve(profile, reviewer):
    if profile.approval_status == CustomerProfile.Approval.APPROVED:
        raise ValidationError("La solicitud ya está aprobada.")
    if missing_documents(profile):
        raise ValidationError("Faltan documentos: no se puede aprobar.")
    profile.approval_status = CustomerProfile.Approval.APPROVED
    profile.rejection_reason = ""
    profile.reviewed_at, profile.reviewed_by = timezone.now(), reviewer
    profile.save()
    transaction.on_commit(lambda: notify_approved(profile))


@transaction.atomic
def reject(profile, reviewer, reason):
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError("Escribe el motivo del rechazo: el cliente lo recibirá por correo.")
    profile.approval_status = CustomerProfile.Approval.REJECTED
    profile.rejection_reason = reason
    profile.reviewed_at, profile.reviewed_by = timezone.now(), reviewer
    profile.save()
    transaction.on_commit(lambda: notify_rejected(profile))


def verify_email(token):
    """Marca el correo como verificado con el enlace del correo de aprobación. Devuelve el perfil."""
    try:
        data = signing.loads(token, salt=VERIFY_SALT, max_age=VERIFY_MAX_AGE)
    except signing.BadSignature:
        raise ValidationError("El enlace no es válido o ya venció. Inicia sesión y pide uno nuevo.")
    profile = CustomerProfile.objects.select_related("user").filter(user_id=data["uid"], user__email=data["email"]).first()
    if profile is None:
        raise ValidationError("El enlace no es válido.")
    if profile.approval_status != CustomerProfile.Approval.APPROVED:
        raise ValidationError("Tu cuenta aún no está aprobada.")
    if not profile.email_verified_at:
        profile.email_verified_at = timezone.now()
        profile.save(update_fields=["email_verified_at", "updated_at"])
    return profile


def resend_verification(profile):
    if profile.approval_status == CustomerProfile.Approval.APPROVED and not profile.email_verified_at:
        notify_approved(profile)
