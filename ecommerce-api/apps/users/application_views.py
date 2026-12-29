"""Endpoints del alta B2B: reenvío de solicitud, verificación del correo y revisión del personal."""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from django.http import FileResponse
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import require_perm

from . import applications
from .models import DOCUMENT_KINDS, CustomerProfile
from .serializers import ApplicationSerializer, UserSerializer, as_drf_error
from .views import ThrottledMixin


class MyApplicationView(APIView):
    """POST multipart: el cliente (rechazado, o que entró con Google) envía o corrige su solicitud."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        profile = CustomerProfile.objects.filter(user=request.user).first()
        if profile is None:
            raise NotFound()
        if profile.approval_status == CustomerProfile.Approval.APPROVED:
            raise serializers.ValidationError({"detail": "Tu cuenta ya está aprobada."})
        ser = ApplicationSerializer(data=request.data, context={"profile": profile})
        ser.is_valid(raise_exception=True)
        try:
            applications.submit_application(profile, **ser.validated_data)
        except DjangoValidationError as e:
            raise as_drf_error(e)
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)


class VerifyEmailView(ThrottledMixin, APIView):
    """POST {token}: confirma el correo con el enlace del correo de aprobación."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            applications.verify_email(str(request.data.get("token", "")))
        except DjangoValidationError as e:
            raise as_drf_error(e)
        return Response({"detail": "Correo confirmado. Ya puedes comprar."})


class ResendVerificationView(ThrottledMixin, APIView):
    """POST: reenvía el correo de confirmación a un cliente aprobado que aún no lo confirma."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        profile = CustomerProfile.objects.filter(user=request.user).first()
        if profile is not None:
            applications.resend_verification(profile)
        return Response({"detail": "Si tu cuenta está aprobada, te enviamos el correo."})


# --------------------------------------------------------------------------- #
# Panel: Solicitudes
# --------------------------------------------------------------------------- #

DOC_LABELS = dict(DOCUMENT_KINDS)


class Pagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


def _row(p):
    u = p.user
    return {
        "id": p.pk, "email": u.email, "name": u.get_full_name() or u.email, "phone": u.phone,
        "business_name": p.business_name, "tax_id": p.tax_id, "establishment_type": p.get_establishment_type_display(),
        "status": p.approval_status, "submitted_at": p.submitted_at, "reviewed_at": p.reviewed_at,
    }


def _detail(p):
    docs = [
        {"id": d.pk, "kind": d.kind, "label": DOC_LABELS[d.kind], "original_name": d.original_name,
         "content_type": d.content_type, "size": d.size}
        for d in p.documents.all()
    ]
    docs.sort(key=lambda d: [k for k, _ in DOCUMENT_KINDS].index(d["kind"]))
    address = p.addresses.filter(is_active=True).order_by("-is_default", "id").first()
    return {
        **_row(p), "rejection_reason": p.rejection_reason, "email_verified": p.email_verified_at is not None,
        "reviewed_by": p.reviewed_by.email if p.reviewed_by else None, "documents": docs,
        "address": None if address is None else {
            "street": address.street, "exterior_number": address.exterior_number, "interior_number": address.interior_number,
            "neighborhood": address.neighborhood, "city": address.city, "state": address.state,
            "postal_code": address.postal_code, "references": address.references,
        },
    }


def _get(pk):
    p = CustomerProfile.objects.select_related("user", "reviewed_by").prefetch_related("documents").filter(pk=pk).first()
    if p is None:
        raise NotFound()
    return p


class ApplicationListView(APIView):
    """GET ?status=pending|approved|rejected&search=  — solicitudes de alta (con conteos por estado)."""

    permission_classes = [require_perm("users.view_customerdocument")]

    def get(self, request):
        base = CustomerProfile.objects.select_related("user").exclude(submitted_at__isnull=True)
        counts = {s: base.filter(approval_status=s).count() for s, _ in CustomerProfile.Approval.choices}
        qs = base
        if st := request.query_params.get("status"):
            qs = qs.filter(approval_status=st)
        if s := request.query_params.get("search", "").strip():
            qs = qs.filter(
                Q(business_name__icontains=s) | Q(tax_id__icontains=s) | Q(user__email__icontains=s)
                | Q(user__first_name__icontains=s) | Q(user__last_name__icontains=s)
            )
        paginator = Pagination()
        page = paginator.paginate_queryset(qs.order_by("-submitted_at"), request)
        data = paginator.get_paginated_response([_row(p) for p in page]).data
        data["counts"] = counts
        return Response(data)


class ApplicationDetailView(APIView):
    permission_classes = [require_perm("users.view_customerdocument")]

    def get(self, request, pk):
        return Response(_detail(_get(pk)))


class ApplicationApproveView(APIView):
    permission_classes = [require_perm("users.change_customerprofile")]

    def post(self, request, pk):
        p = _get(pk)
        try:
            applications.approve(p, request.user)
        except DjangoValidationError as e:
            raise as_drf_error(e)
        return Response(_detail(_get(pk)))


class ApplicationRejectView(APIView):
    permission_classes = [require_perm("users.change_customerprofile")]

    def post(self, request, pk):
        p = _get(pk)
        try:
            applications.reject(p, request.user, request.data.get("reason", ""))
        except DjangoValidationError as e:
            raise as_drf_error(e)
        return Response(_detail(_get(pk)))


class ApplicationDocumentView(APIView):
    """GET: descarga un documento. Solo personal autorizado; nunca se sirve desde /media."""

    permission_classes = [require_perm("users.view_customerdocument")]

    def get(self, request, pk, doc_id):
        doc = _get(pk).documents.filter(pk=doc_id).first()
        if doc is None:
            raise NotFound()
        response = FileResponse(doc.file.open("rb"), content_type=doc.content_type)
        response["Content-Disposition"] = 'inline; filename="%s"' % (doc.kind + "." + doc.file.name.rsplit(".", 1)[-1])
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Security-Policy"] = "default-src 'none'; sandbox"
        return response
