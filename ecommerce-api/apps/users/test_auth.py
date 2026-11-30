import re
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from .google import GoogleNotConfigured, InvalidGoogleToken, verify_google_token
from .models import CustomerProfile, User
from .roles import Role
from .services import create_staff_member, register_customer

BASE = "/api/auth/"
EMAIL = "ana@example.com"
STRONG = "Clave-Segura-9731"
OTHER_STRONG = "Otra-Clave-Distinta-4482"
GOOGLE_VERIFY = "apps.users.views.verify_google_token"


def bearer(token):
    return {"HTTP_AUTHORIZATION": f"Bearer {token}"}


class AuthTestCase(TestCase):
    def setUp(self):
        cache.clear()  # reinicia el límite de intentos entre pruebas
        self.api = APIClient()

    def make_user(self, **kw):
        kw.setdefault("email", EMAIL)
        kw.setdefault("password", STRONG)
        kw.setdefault("first_name", "Ana")
        return register_customer(**kw)

    def login(self, email=EMAIL, password=STRONG):
        response = self.api.post(f"{BASE}login/", {"email": email, "password": password}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()


class RegisterTests(AuthTestCase):
    def payload(self, **overrides):
        data = {"email": "Ana@Example.com", "password": STRONG, "first_name": "Ana"}
        data.update(overrides)
        return data

    def test_register_creates_a_customer_and_returns_tokens(self):
        response = self.api.post(f"{BASE}register/", self.payload(), format="json")
        self.assertEqual(response.status_code, 201, response.content)
        data = response.json()
        self.assertEqual(data["user"]["email"], EMAIL)
        self.assertEqual(data["user"]["roles"], [Role.CUSTOMER])
        self.assertTrue(data["access"] and data["refresh"])
        user = User.objects.get(email=EMAIL)
        self.assertTrue(user.check_password(STRONG))
        self.assertTrue(CustomerProfile.objects.filter(user=user).exists())

    def test_access_token_from_register_works_immediately(self):
        access = self.api.post(f"{BASE}register/", self.payload(), format="json").json()["access"]
        self.assertEqual(self.api.get(f"{BASE}me/", **bearer(access)).status_code, 200)

    def test_validations(self):
        self.make_user()
        cases = {
            "correo repetido (sin importar mayúsculas)": (self.payload(email="ANA@example.com"), "email"),
            "contraseña débil": (self.payload(email="otro@example.com", password="123"), "password"),
            "contraseña común": (self.payload(email="otro@example.com", password="password"), "password"),
            "sin nombre": (self.payload(email="otro@example.com", first_name=""), "first_name"),
            "teléfono inválido": (self.payload(email="otro@example.com", phone="abc"), "phone"),
            "correo inválido": (self.payload(email="no-es-correo"), "email"),
        }
        for label, (data, field) in cases.items():
            response = self.api.post(f"{BASE}register/", data, format="json")
            self.assertEqual(response.status_code, 400, label)
            self.assertIn(field, response.json(), label)
        self.assertEqual(User.objects.count(), 1)


class LoginAndTokenTests(AuthTestCase):
    def setUp(self):
        super().setUp()
        self.user = self.make_user()

    def test_login_returns_tokens_user_and_role_claim(self):
        data = self.login("ANA@example.com")  # el correo no distingue mayúsculas
        self.assertEqual(data["user"]["email"], EMAIL)
        self.assertEqual(AccessToken(data["access"])["roles"], [Role.CUSTOMER])
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.last_login)

    def test_bad_credentials_are_rejected(self):
        google_only = User.objects.create_user("google@example.com")  # sin contraseña
        inactive = self.make_user(email="off@example.com")
        inactive.is_active = False
        inactive.save()
        for email, password in (
            (EMAIL, "incorrecta"), ("nadie@example.com", STRONG),
            (google_only.email, STRONG), ("off@example.com", STRONG),
        ):
            response = self.api.post(f"{BASE}login/", {"email": email, "password": password}, format="json")
            self.assertEqual(response.status_code, 401, email)

    def test_protected_endpoint_needs_a_valid_token(self):
        access = self.login()["access"]
        self.assertEqual(self.api.get(f"{BASE}me/", **bearer(access)).json()["email"], EMAIL)
        self.assertEqual(self.api.get(f"{BASE}me/").status_code, 401)
        self.assertEqual(self.api.get(f"{BASE}me/", **bearer("basura")).status_code, 401)

    def test_refresh_rotates_and_invalidates_the_old_token(self):
        old = self.login()["refresh"]
        response = self.api.post(f"{BASE}refresh/", {"refresh": old}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertTrue(data["access"])
        self.assertNotEqual(data["refresh"], old)
        self.assertEqual(self.api.post(f"{BASE}refresh/", {"refresh": old}, format="json").status_code, 401)
        self.assertEqual(self.api.post(f"{BASE}refresh/", {"refresh": data["refresh"]}, format="json").status_code, 200)

    def test_logout_blacklists_the_refresh_token(self):
        refresh = self.login()["refresh"]
        self.assertEqual(self.api.post(f"{BASE}logout/", {"refresh": refresh}, format="json").status_code, 204)
        self.assertEqual(self.api.post(f"{BASE}refresh/", {"refresh": refresh}, format="json").status_code, 401)
        self.assertEqual(self.api.post(f"{BASE}logout/", {"refresh": refresh}, format="json").status_code, 400)
        self.assertEqual(self.api.post(f"{BASE}logout/", {"refresh": "basura"}, format="json").status_code, 400)
        self.assertEqual(self.api.post(f"{BASE}logout/", {}, format="json").status_code, 400)


class ProfileTests(AuthTestCase):
    def test_me_updates_only_allowed_fields(self):
        self.make_user()
        access = self.login()["access"]
        response = self.api.patch(
            f"{BASE}me/",
            {"first_name": "Ana María", "phone": "5512345678",
             "email": "otro@example.com", "roles": [Role.ADMIN]},
            format="json", **bearer(access),
        )
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual((data["first_name"], data["phone"]), ("Ana María", "5512345678"))
        self.assertEqual((data["email"], data["roles"]), (EMAIL, [Role.CUSTOMER]))
        bad = self.api.patch(f"{BASE}me/", {"phone": "abc"}, format="json", **bearer(access))
        self.assertEqual(bad.status_code, 400)

    def test_password_change(self):
        user = self.make_user()
        tokens = self.login()
        url, auth = f"{BASE}password/change/", bearer(tokens["access"])

        wrong = self.api.post(url, {"old_password": "mal", "new_password": OTHER_STRONG}, format="json", **auth)
        self.assertEqual(wrong.status_code, 400)
        self.assertIn("old_password", wrong.json())
        weak = self.api.post(url, {"old_password": STRONG, "new_password": "123"}, format="json", **auth)
        self.assertEqual(weak.status_code, 400)

        ok = self.api.post(url, {"old_password": STRONG, "new_password": OTHER_STRONG}, format="json", **auth)
        self.assertEqual(ok.status_code, 200, ok.content)
        new_tokens = ok.json()
        user.refresh_from_db()
        self.assertTrue(user.check_password(OTHER_STRONG))
        # La sesión anterior se cierra; la nueva sigue viva.
        self.assertEqual(self.api.post(f"{BASE}refresh/", {"refresh": tokens["refresh"]}, format="json").status_code, 401)
        self.assertEqual(self.api.post(f"{BASE}refresh/", {"refresh": new_tokens["refresh"]}, format="json").status_code, 200)
        self.assertEqual(
            self.api.post(f"{BASE}login/", {"email": EMAIL, "password": STRONG}, format="json").status_code, 401
        )

    def test_password_change_requires_login(self):
        response = self.api.post(f"{BASE}password/change/", {"old_password": "a", "new_password": "b"}, format="json")
        self.assertEqual(response.status_code, 401)


class PasswordResetTests(AuthTestCase):
    def request_reset(self, email):
        return self.api.post(f"{BASE}password-reset/", {"email": email}, format="json")

    def link_params(self):
        match = re.search(r"uid=([\w-]+)&token=([\w-]+)", mail.outbox[-1].body)
        self.assertIsNotNone(match, mail.outbox[-1].body)
        return {"uid": match.group(1), "token": match.group(2)}

    def test_email_is_sent_only_for_active_accounts_but_answer_is_identical(self):
        self.make_user()
        inactive = self.make_user(email="off@example.com")
        inactive.is_active = False
        inactive.save()
        answers = set()
        for email in (EMAIL, "nadie@example.com", "off@example.com"):
            response = self.request_reset(email)
            self.assertEqual(response.status_code, 200)
            answers.add(response.json()["detail"])
        self.assertEqual(len(answers), 1)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [EMAIL])
        self.assertIn("Mi tienda", mail.outbox[0].subject)

    def test_full_reset_flow(self):
        self.make_user()
        old_refresh = self.login()["refresh"]
        self.request_reset(EMAIL)
        params = self.link_params()

        weak = self.api.post(f"{BASE}password-reset/confirm/", {**params, "new_password": "123"}, format="json")
        self.assertEqual(weak.status_code, 400)
        self.assertIn("new_password", weak.json())

        ok = self.api.post(f"{BASE}password-reset/confirm/", {**params, "new_password": OTHER_STRONG}, format="json")
        self.assertEqual(ok.status_code, 200, ok.content)
        self.login(password=OTHER_STRONG)
        self.assertEqual(
            self.api.post(f"{BASE}login/", {"email": EMAIL, "password": STRONG}, format="json").status_code, 401
        )
        # Las sesiones abiertas se cierran y el enlace no sirve dos veces.
        self.assertEqual(self.api.post(f"{BASE}refresh/", {"refresh": old_refresh}, format="json").status_code, 401)
        again = self.api.post(f"{BASE}password-reset/confirm/", {**params, "new_password": STRONG}, format="json")
        self.assertEqual(again.status_code, 400)

    def test_invalid_links_are_rejected(self):
        user = self.make_user()
        self.request_reset(EMAIL)
        params = self.link_params()
        for bad in (
            {**params, "token": "token-falso"},
            {**params, "uid": "@@@"},
            {**params, "uid": "MTIzNDU2"},  # usuario inexistente
        ):
            response = self.api.post(f"{BASE}password-reset/confirm/", {**bad, "new_password": OTHER_STRONG}, format="json")
            self.assertEqual(response.status_code, 400, bad)
        user.refresh_from_db()
        self.assertTrue(user.check_password(STRONG))


class GoogleLoginTests(AuthTestCase):
    INFO = {"email": "Nuevo@Gmail.com", "email_verified": True,
            "given_name": "Nuevo", "family_name": "Usuario"}

    def google(self, **mock_kwargs):
        return mock.patch(GOOGLE_VERIFY, **mock_kwargs)

    def post(self):
        return self.api.post(f"{BASE}google/", {"id_token": "token-de-google"}, format="json")

    def test_new_google_user_becomes_a_customer(self):
        with self.google(return_value=self.INFO):
            response = self.post()
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual(data["user"]["email"], "nuevo@gmail.com")
        self.assertEqual(data["user"]["roles"], [Role.CUSTOMER])
        self.assertTrue(data["access"] and data["refresh"])
        user = User.objects.get(email="nuevo@gmail.com")
        self.assertFalse(user.has_usable_password())
        self.assertEqual((user.first_name, user.last_name), ("Nuevo", "Usuario"))

    def test_existing_account_is_reused_not_duplicated(self):
        existing = self.make_user(email="nuevo@gmail.com")
        with self.google(return_value=self.INFO):
            first, second = self.post(), self.post()
        self.assertEqual(first.json()["user"]["id"], existing.id)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(User.objects.count(), 1)
        existing.refresh_from_db()
        self.assertTrue(existing.check_password(STRONG))  # su contraseña sigue funcionando

    def test_errors(self):
        with self.google(side_effect=InvalidGoogleToken("x")):
            self.assertEqual(self.post().status_code, 401)
        with self.google(side_effect=GoogleNotConfigured()):
            self.assertEqual(self.post().status_code, 503)
        self.assertEqual(self.api.post(f"{BASE}google/", {}, format="json").status_code, 400)
        inactive = self.make_user(email="nuevo@gmail.com")
        inactive.is_active = False
        inactive.save()
        with self.google(return_value=self.INFO):
            self.assertEqual(self.post().status_code, 401)

    def test_token_verification(self):
        with override_settings(GOOGLE_CLIENT_IDS=[]):
            with self.assertRaises(GoogleNotConfigured):
                verify_google_token("x")
        target = "google.oauth2.id_token.verify_oauth2_token"
        with override_settings(GOOGLE_CLIENT_IDS=["cliente-web"]):
            with mock.patch(target, return_value=self.INFO):
                self.assertEqual(verify_google_token("x")["email"], "Nuevo@Gmail.com")
            with mock.patch(target, return_value={**self.INFO, "email_verified": False}):
                with self.assertRaises(InvalidGoogleToken):
                    verify_google_token("x")
            with mock.patch(target, side_effect=ValueError("firma inválida")):
                with self.assertRaises(InvalidGoogleToken):
                    verify_google_token("x")


class JwtWithStaffApiTests(AuthTestCase):
    def test_jwt_opens_the_role_protected_endpoints(self):
        call_command("create_roles", verbosity=0)
        create_staff_member(email="catalogo@example.com", password=STRONG, role=Role.CATALOG_MANAGER)
        self.make_user()
        url = "/api/catalogo/admin/products/"

        manager = self.login("catalogo@example.com")
        self.assertEqual(self.api.get(url, **bearer(manager["access"])).status_code, 200)
        self.assertEqual(self.api.get(url, **bearer(self.login()["access"])).status_code, 403)
        self.assertEqual(self.api.get(url).status_code, 401)


class AddressApiTests(AuthTestCase):
    URL = f"{BASE}addresses/"

    def payload(self, **overrides):
        data = {
            "label": "Casa", "recipient_name": "Ana Pérez", "phone": "5512345678",
            "street": "Av. Reforma", "exterior_number": "100", "neighborhood": "Juárez",
            "city": "Ciudad de México", "state": "CDMX", "postal_code": "06600",
        }
        data.update(overrides)
        return data

    def setUp(self):
        super().setUp()
        self.make_user()
        self.auth = bearer(self.login()["access"])

    def test_requires_login(self):
        self.assertEqual(self.api.get(self.URL).status_code, 401)

    def test_create_list_update_and_default_rules(self):
        first = self.api.post(self.URL, self.payload(), format="json", **self.auth)
        self.assertEqual(first.status_code, 201, first.content)
        self.assertTrue(first.json()["is_default"])  # la primera queda como principal

        second = self.api.post(self.URL, self.payload(label="Trabajo", is_default=True), format="json", **self.auth)
        self.assertEqual(second.status_code, 201, second.content)
        listing = self.api.get(self.URL, **self.auth).json()
        self.assertEqual({a["label"]: a["is_default"] for a in listing}, {"Casa": False, "Trabajo": True})

        patched = self.api.patch(f"{self.URL}{first.json()['id']}/", {"street": "Nueva calle"}, format="json", **self.auth)
        self.assertEqual(patched.json()["street"], "Nueva calle")

    def test_validation(self):
        bad_postal = self.api.post(self.URL, self.payload(postal_code="123"), format="json", **self.auth)
        self.assertEqual(bad_postal.status_code, 400)
        self.assertIn("postal_code", bad_postal.json())
        missing = self.api.post(self.URL, self.payload(street=""), format="json", **self.auth)
        self.assertEqual(missing.status_code, 400)

    def test_delete_deactivates_and_addresses_are_private(self):
        created = self.api.post(self.URL, self.payload(), format="json", **self.auth).json()
        self.assertEqual(self.api.delete(f"{self.URL}{created['id']}/", **self.auth).status_code, 204)
        self.assertEqual(self.api.get(self.URL, **self.auth).json(), [])
        from .models import Address
        self.assertFalse(Address.objects.get(pk=created["id"]).is_active)

        other = self.make_user(email="otra@example.com")
        mine = self.api.post(self.URL, self.payload(), format="json", **self.auth).json()
        other_auth = bearer(self.login("otra@example.com")["access"])
        self.assertEqual(self.api.get(self.URL, **other_auth).json(), [])
        self.assertEqual(self.api.get(f"{self.URL}{mine['id']}/", **other_auth).status_code, 404)
        self.assertEqual(self.api.delete(f"{self.URL}{mine['id']}/", **other_auth).status_code, 404)
