import shutil
import tempfile

from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.catalogo.models import Category, Product, ProductVariant
from apps.tienda.models import ConfiguracionTienda
from apps.users import applications
from apps.users.models import CustomerProfile, User
from apps.users.roles import Role
from apps.users.services import create_staff_member, register_customer

PDF = b"%PDF-1.4\n%fake\n"
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20
KINDS = ["constancia_fiscal", "comprobante_domicilio", "identificacion", "aviso_apertura", "aviso_funcionamiento"]
STRONG = "Zx9!kLm2#pQw"


def docs(skip=()):
    return {k: SimpleUploadedFile(f"{k}.pdf", PDF, "application/pdf") for k in KINDS if k not in skip}


def form(**kw):
    data = {
        "email": "farmacia@example.com", "password": STRONG, "first_name": "Rosa", "last_name": "Pérez",
        "phone": "5512345678", "business_name": "Farmacia del Centro SA de CV", "tax_id": "FDC010101AB1",
        "establishment_type": "farmacia", "street": "Av. Reforma", "exterior_number": "100",
        "neighborhood": "Centro", "city": "Mérida", "state": "Yucatán", "postal_code": "97000",
    }
    data.update(docs())
    data.update(kw)
    return {k: v for k, v in data.items() if v is not None}


class ApprovalBase(TestCase):
    def setUp(self):
        cache.clear()
        self._tmp = tempfile.mkdtemp()
        self._ov = override_settings(PRIVATE_ROOT=self._tmp)
        self._ov.enable()
        call_command("create_roles", verbosity=0)
        cfg = ConfiguracionTienda.load()
        cfg.require_customer_approval = True
        cfg.contact_email = "ventas@example.com"
        cfg.save()
        self.api = APIClient()
        self.admin = create_staff_member(email="a@example.com", password="x", role=Role.ADMIN)
        self.orders = create_staff_member(email="o@example.com", password="x", role=Role.ORDER_MANAGER)

    def tearDown(self):
        self._ov.disable()
        shutil.rmtree(self._tmp, ignore_errors=True)

    def register(self, **kw):
        with self.captureOnCommitCallbacks(execute=True):
            return self.api.post("/api/auth/register/", form(**kw), format="multipart")

    def staff(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api


class RegistrationTests(ApprovalBase):
    def test_register_creates_pending_account_with_documents_address_and_emails(self):
        r = self.register()
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["user"]["account"]["status"], "pending")
        self.assertFalse(r.json()["user"]["account"]["can_buy"])
        p = CustomerProfile.objects.get(user__email="farmacia@example.com")
        self.assertEqual(p.documents.count(), 5)
        self.assertEqual(p.tax_id, "FDC010101AB1")
        self.assertEqual(p.addresses.count(), 1)
        self.assertIsNone(p.email_verified_at)
        to = sorted(m.to[0] for m in mail.outbox)
        self.assertEqual(to, ["farmacia@example.com", "ventas@example.com"])
        self.assertIn("analizar tu perfil", [m for m in mail.outbox if m.to[0] == "farmacia@example.com"][0].body)

    def test_missing_document_or_bad_data_is_rejected_and_nothing_is_created(self):
        for kw in ({"aviso_apertura": None}, {"tax_id": "123"}, {"street": None}, {"phone": None}):
            r = self.register(**kw)
            self.assertEqual(r.status_code, 400, kw)
        self.assertFalse(User.objects.filter(email="farmacia@example.com").exists())

    def test_documents_are_validated_by_content_and_size(self):
        bad = SimpleUploadedFile("x.pdf", b"MZ not a pdf", "application/pdf")
        self.assertEqual(self.register(identificacion=bad).status_code, 400)
        big = SimpleUploadedFile("x.pdf", PDF + b"0" * (5 * 1024 * 1024), "application/pdf")
        self.assertEqual(self.register(identificacion=big).status_code, 400)
        ok = SimpleUploadedFile("foto.exe", PNG, "application/x-msdownload")  # el nombre no manda: el contenido sí
        self.assertEqual(self.register(identificacion=ok).status_code, 201)

    def test_store_without_approval_keeps_simple_registration(self):
        cfg = ConfiguracionTienda.load(); cfg.require_customer_approval = False; cfg.save()
        r = self.api.post("/api/auth/register/", {"email": "n@example.com", "password": STRONG, "first_name": "N"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(r.json()["user"]["account"]["can_buy"])

    def test_panel_created_customers_are_approved(self):
        u = register_customer(email="c@example.com", password="x", first_name="C")
        self.assertTrue(u.customer_profile.can_buy)


class ReviewTests(ApprovalBase):
    def setUp(self):
        super().setUp()
        self.register()
        self.profile = CustomerProfile.objects.get(user__email="farmacia@example.com")
        mail.outbox.clear()
        self.url = f"/api/auth/admin/applications/{self.profile.pk}/"

    def test_only_admin_sees_applications_and_documents(self):
        self.assertEqual(self.staff(self.admin).get("/api/auth/admin/applications/").status_code, 200)
        self.assertEqual(self.staff(self.orders).get("/api/auth/admin/applications/").status_code, 403)
        self.assertEqual(self.api.get("/api/auth/admin/applications/").status_code, 401)
        doc = self.profile.documents.first()
        self.assertEqual(self.staff(self.orders).get(f"{self.url}documents/{doc.pk}/").status_code, 403)
        r = self.staff(self.admin).get(f"{self.url}documents/{doc.pk}/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r["Content-Type"], "application/pdf")
        self.assertEqual(r["Cache-Control"], "private, no-store")
        self.assertEqual(b"".join(r.streaming_content), PDF)

    def test_documents_are_not_under_media(self):
        from django.conf import settings
        path = self.profile.documents.first().file.path
        self.assertFalse(path.startswith(str(settings.MEDIA_ROOT)))

    def test_list_filters_by_status_and_counts(self):
        data = self.staff(self.admin).get("/api/auth/admin/applications/?status=pending").json()
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["counts"]["pending"], 1)
        self.assertEqual(self.staff(self.admin).get("/api/auth/admin/applications/?status=approved").json()["count"], 0)

    def test_approve_sends_email_whose_link_verifies_the_email(self):
        with self.captureOnCommitCallbacks(execute=True):
            r = self.staff(self.admin).post(f"{self.url}approve/")
        self.assertEqual(r.status_code, 200, r.content)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.approval_status, "approved")
        self.assertFalse(self.profile.can_buy)  # falta confirmar el correo
        body = mail.outbox[0].body
        token = body.split("token=")[1].split()[0]
        r = self.api.post("/api/auth/verify-email/", {"token": token}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.profile.refresh_from_db()
        self.assertTrue(self.profile.can_buy)

    def test_verify_email_rejects_garbage_and_unapproved(self):
        self.assertEqual(self.api.post("/api/auth/verify-email/", {"token": "x"}, format="json").status_code, 400)
        token = applications.make_verify_token(self.profile.user)
        self.assertEqual(self.api.post("/api/auth/verify-email/", {"token": token}, format="json").status_code, 400)

    def test_reject_needs_reason_emails_it_and_allows_resubmission(self):
        api = self.staff(self.admin)
        self.assertEqual(api.post(f"{self.url}reject/", {"reason": " "}, format="json").status_code, 400)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(api.post(f"{self.url}reject/", {"reason": "Constancia vencida"}, format="json").status_code, 200)
        self.assertIn("Constancia vencida", mail.outbox[0].body)
        client = APIClient(); client.force_authenticate(self.profile.user)
        self.assertEqual(client.get("/api/auth/me/").json()["account"]["status"], "rejected")
        data = {k: v for k, v in form().items() if k not in ("email", "password", "first_name", "last_name", "phone")}
        r = client.post("/api/auth/me/application/", data, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.approval_status, "pending")
        self.assertEqual(self.profile.rejection_reason, "")

    def test_resubmit_can_keep_documents_already_uploaded(self):
        self.profile.approval_status = "rejected"; self.profile.save()
        client = APIClient(); client.force_authenticate(self.profile.user)
        data = {k: v for k, v in form().items() if k not in KINDS}
        data["identificacion"] = SimpleUploadedFile("nueva.png", PNG, "image/png")
        r = client.post("/api/auth/me/application/", data, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.profile.documents.get(kind="identificacion").content_type, "image/png")
        self.assertEqual(self.profile.documents.count(), 5)

    def test_approved_account_cannot_resubmit(self):
        self.profile.approval_status = "approved"; self.profile.save()
        client = APIClient(); client.force_authenticate(self.profile.user)
        self.assertEqual(client.post("/api/auth/me/application/", form(), format="multipart").status_code, 400)


class PurchaseBlockTests(ApprovalBase):
    def setUp(self):
        super().setUp()
        self.register()
        self.user = User.objects.get(email="farmacia@example.com")
        cat = Category.objects.create(name="Med", slug="med")
        prod = Product.objects.create(name="Paracetamol", slug="paracetamol", category=cat, is_active=True)
        self.variant = ProductVariant.objects.create(product=prod, sku="P1", price="10.00", stock=50, is_active=True)
        self.client_api = APIClient(); self.client_api.force_authenticate(self.user)

    def add(self):
        return self.client_api.post("/api/pedidos/cart/items/", {"variant": self.variant.pk, "quantity": 1}, format="json")

    def test_pending_cannot_add_to_cart_or_checkout_but_can_read_cart(self):
        r = self.add()
        self.assertEqual(r.status_code, 403)
        self.assertIn("en revisión", r.json()["detail"])
        self.assertEqual(self.client_api.post("/api/pedidos/checkout/", {}, format="json").status_code, 403)
        self.assertEqual(self.client_api.get("/api/pedidos/cart/").status_code, 200)

    def test_approved_but_unverified_cannot_buy_until_email_confirmed(self):
        applications.approve(self.user.customer_profile, self.admin)
        r = self.add()
        self.assertEqual(r.status_code, 403)
        self.assertIn("Confirma tu correo", r.json()["detail"])
        applications.verify_email(applications.make_verify_token(self.user))
        self.assertEqual(self.add().status_code, 201)
