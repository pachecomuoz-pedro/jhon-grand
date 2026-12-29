from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from PIL import Image, UnidentifiedImageError
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import ModelPermissions

from . import services
from .models import LandingAsset, LandingSection
from .schema import BY_KEY, KEYS, SECTIONS

IMAGE_EXTS = {"jpg", "jpeg", "png", "webp", "gif"}
VIDEO_EXTS = {"mp4", "webm"}
MAX_IMAGE_MB = 5
MAX_VIDEO_MB = 50


def _errors(exc):
    return ValidationError({"detail": exc.messages[0] if exc.messages else "Contenido no válido."})


class LandingPublicView(APIView):
    """GET /api/landing/ : secciones visibles de la landing, en orden (sin login)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response({"sections": services.public_sections(request)})


class LandingAdminView(APIView):
    """GET /api/landing/admin/ : esquema + contenido de todas las secciones (para el editor)."""

    permission_classes = [ModelPermissions]
    queryset = LandingSection.objects.all()

    def get(self, request):
        return Response({
            "schema": SECTIONS,
            "sections": services.present(services.effective_sections(), request, admin=True),
        })


class LandingSectionView(APIView):
    """PUT /api/landing/admin/sections/<key>/ {enabled?, data?} · DELETE vuelve al contenido original."""

    permission_classes = [ModelPermissions]
    queryset = LandingSection.objects.all()

    def put(self, request, key):
        if key not in BY_KEY:
            raise Http404
        kwargs = {}
        if "enabled" in request.data:
            kwargs["enabled"] = request.data["enabled"] in (True, "true", "True", 1, "1")
        if "data" in request.data:
            kwargs["data"] = request.data["data"]
        try:
            services.save_section(key, **kwargs)
        except DjangoValidationError as exc:
            raise _errors(exc)
        section = next(s for s in services.effective_sections() if s["key"] == key)
        return Response(services.present([section], request, admin=True)[0])

    def delete(self, request, key):
        if key not in BY_KEY:
            raise Http404
        LandingSection.objects.filter(key=key).delete()
        return Response(status=204)


class LandingOrderView(APIView):
    """PUT /api/landing/admin/order/ {keys: [...]} : orden de las secciones."""

    permission_classes = [ModelPermissions]
    queryset = LandingSection.objects.all()

    def put(self, request):
        keys = request.data.get("keys")
        if not isinstance(keys, list):
            raise ValidationError({"detail": "Envía la lista de secciones."})
        try:
            services.save_order(keys)
        except DjangoValidationError as exc:
            raise _errors(exc)
        return Response({"keys": [s["key"] for s in services.effective_sections()]})


def _sniff_video(upload):
    head = upload.read(16)
    upload.seek(0)
    return head[4:8] == b"ftyp" or head[:4] == b"\x1aE\xdf\xa3"  # MP4/MOV o WebM (EBML)


class LandingAssetView(APIView):
    """POST /api/landing/admin/assets/ (multipart `file`): sube una imagen o video y devuelve {id, url, kind}."""

    permission_classes = [ModelPermissions]
    queryset = LandingAsset.objects.all()
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if not upload:
            raise ValidationError({"detail": "Elige un archivo."})
        ext = upload.name.rsplit(".", 1)[-1].lower() if "." in upload.name else ""
        if ext in IMAGE_EXTS:
            kind, limit = LandingAsset.Kind.IMAGE, MAX_IMAGE_MB
        elif ext in VIDEO_EXTS:
            kind, limit = LandingAsset.Kind.VIDEO, MAX_VIDEO_MB
        else:
            raise ValidationError({"detail": "Formato no permitido. Imágenes: JPG, PNG, WebP o GIF. Videos: MP4 o WebM."})
        if upload.size > limit * 1024 * 1024:
            raise ValidationError({"detail": f"El archivo pesa más de {limit} MB."})
        if kind == LandingAsset.Kind.IMAGE:
            try:
                Image.open(upload).verify()
            except (UnidentifiedImageError, OSError, ValueError):
                raise ValidationError({"detail": "La imagen está dañada o no es válida."})
            upload.seek(0)
        elif not _sniff_video(upload):
            raise ValidationError({"detail": "El video no es un MP4 o WebM válido."})
        asset = LandingAsset.objects.create(file=upload, kind=kind, original_name=upload.name[:200], size=upload.size)
        asset.optimize()
        return Response(
            {"id": asset.pk, "kind": asset.kind, "url": request.build_absolute_uri(asset.file.url), "name": asset.original_name},
            status=201,
        )
