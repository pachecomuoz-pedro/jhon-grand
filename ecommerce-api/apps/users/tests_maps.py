from unittest import mock

from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient

from apps.users import maps
from apps.users.services import register_customer

LONG = "https://www.google.com/maps/place/Av.+Dr.+Ignacio+Morones+Prieto+1234,+Cuauht%C3%A9moc/@19.4326077,-99.1332080,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d19.4326999!4d-99.1331999"


class FakeResponse:
    def __init__(self, status=200, location="", body=b""):
        self.status_code, self.headers = status, {"Location": location} if location else {}
        self.is_redirect = bool(location)
        self.raw = mock.Mock(read=mock.Mock(return_value=body))

    def close(self):
        pass


class ParseTests(SimpleTestCase):
    def test_pin_has_priority_over_viewport(self):
        self.assertEqual(maps.parse_coordinates(LONG), (19.4326999, -99.1331999))

    def test_other_formats(self):
        cases = {
            "https://www.google.com/maps/@25.6866,-100.3161,15z": (25.6866, -100.3161),
            "https://www.google.com/maps?q=20.9674,-89.5926": (20.9674, -89.5926),
            "https://www.google.com/maps/search/?api=1&query=20.9674%2C-89.5926": (20.9674, -89.5926),
            "https://www.google.com/maps/place/20.9674,-89.5926": (20.9674, -89.5926),
        }
        for url, expected in cases.items():
            self.assertEqual(maps.parse_coordinates(url), expected, url)

    def test_rejects_nonsense(self):
        self.assertIsNone(maps.parse_coordinates("https://www.google.com/maps/@999,500,1z"))
        self.assertIsNone(maps.parse_coordinates("https://www.google.com/maps/place/Algo"))

    def test_place_text(self):
        self.assertEqual(maps.parse_place_text(LONG), "Av. Dr. Ignacio Morones Prieto 1234, Cuauhtémoc")
        self.assertEqual(maps.parse_place_text("https://www.google.com/maps/place/20.9,-89.5"), "")


class ResolveTests(SimpleTestCase):
    def test_rejects_other_domains(self):
        for bad in ("https://evil.example.com/maps/@1,2,3z", "http://localhost/x", "ftp://www.google.com/maps", "hola"):
            with self.assertRaises(maps.MapsLinkError, msg=bad):
                maps.resolve(bad)

    def test_long_link_needs_no_network(self):
        with mock.patch.object(maps.requests, "get") as get:
            lat, lng, _ = maps.resolve(LONG)
        get.assert_not_called()
        self.assertEqual((lat, lng), (19.4326999, -99.1331999))

    def test_short_link_follows_redirects_through_consent(self):
        hops = [
            FakeResponse(302, "https://consent.google.com/m?continue=https://www.google.com/maps/place/X/@20.5,-89.5,17z/data=!3d20.51!4d-89.51&gl=MX"),
        ]
        with mock.patch.object(maps.requests, "get", side_effect=hops) as get:
            lat, lng, _ = maps.resolve("https://maps.app.goo.gl/abc123")
        self.assertEqual((lat, lng), (20.51, -89.51))
        self.assertEqual(get.call_count, 1)

    def test_redirect_to_foreign_host_is_refused(self):
        with mock.patch.object(maps.requests, "get", return_value=FakeResponse(302, "https://evil.example.com/steal")):
            with self.assertRaises(maps.MapsLinkError):
                maps.resolve("https://maps.app.goo.gl/abc123")

    def test_falls_back_to_page_preview(self):
        body = b'<meta content="https://maps.google.com/maps/api/staticmap?center=19.5%2C-99.2&zoom=15">'
        with mock.patch.object(maps.requests, "get", return_value=FakeResponse(200, body=body)):
            lat, lng, _ = maps.resolve("https://maps.app.goo.gl/abc123")
        self.assertEqual((lat, lng), (19.5, -99.2))

    def test_network_failure_is_friendly(self):
        with mock.patch.object(maps.requests, "get", side_effect=maps.requests.ConnectionError()):
            with self.assertRaises(maps.MapsLinkError):
                maps.resolve("https://maps.app.goo.gl/abc123")

    def test_reverse_geocode_maps_fields(self):
        payload = {"address": {"road": "Avenida Morones Prieto", "house_number": "1234", "suburb": "Del Valle", "postcode": "66220", "city": "San Pedro", "state": "Nuevo León"}}
        ok = mock.Mock(json=mock.Mock(return_value=payload), raise_for_status=mock.Mock())
        with mock.patch.object(maps.requests, "get", return_value=ok):
            got = maps.reverse_geocode(25.6, -100.3)
        self.assertEqual(got, {"street": "Avenida Morones Prieto", "exterior_number": "1234", "neighborhood": "Del Valle", "postal_code": "66220", "city": "San Pedro", "state": "Nuevo León"})

    @override_settings(GEOCODER_URL="")
    def test_geocoder_can_be_off(self):
        self.assertIsNone(maps.reverse_geocode(25.6, -100.3))


class ResolveApiTests(TestCase):
    URL = "/api/auth/maps/resolve/"

    def setUp(self):
        self.user = register_customer(email="c@example.com", password="Contra-Segura-482")
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def test_returns_coordinates_and_proposal(self):
        with mock.patch.object(maps, "reverse_geocode", return_value={"street": "Calle X", "city": "Mérida"}):
            r = self.api.post(self.URL, {"url": LONG}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        d = r.json()
        self.assertEqual((d["latitude"], d["longitude"]), ("19.432700", "-99.133200"))
        self.assertEqual(d["address"]["street"], "Calle X")
        self.assertIn("query=19.432700,-99.133200", d["maps_url"])

    def test_bad_link_and_auth(self):
        self.assertEqual(self.api.post(self.URL, {"url": "https://evil.example.com"}, format="json").status_code, 400)
        self.assertEqual(self.api.post(self.URL, {}, format="json").status_code, 400)
        self.assertEqual(APIClient().post(self.URL, {"url": LONG}, format="json").status_code, 401)

    def test_saved_address_keeps_coordinates(self):
        data = {"label": "Casa", "recipient_name": "Ana", "phone": "5511112222", "street": "Calle", "exterior_number": "1",
                "neighborhood": "Col", "city": "CDMX", "state": "CDMX", "postal_code": "06780", "latitude": "19.432700", "longitude": "-99.133200"}
        r = self.api.post("/api/auth/addresses/", data, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["latitude"], "19.432700")
