"""Ubicación a partir de un enlace de Google Maps.

Qué hace, sin usar la API de pago de Google:
  1. Saca las coordenadas del enlace (los enlaces largos las traen; los cortos `maps.app.goo.gl/...` se
     abren en el servidor siguiendo sus redirecciones, solo hacia dominios de Google).
  2. Opcional: con las coordenadas consulta un geocodificador inverso (Nominatim/OpenStreetMap por defecto)
     para proponer calle, colonia, C.P., ciudad y estado. Es una propuesta: el cliente la revisa.
"""
import re
from decimal import ROUND_HALF_UP, Decimal
from urllib.parse import parse_qs, unquote, urljoin, urlparse

import requests
from django.conf import settings

TIMEOUT = 5
MAX_REDIRECTS = 5
MAX_BODY = 300_000
UA = "Mozilla/5.0 (compatible; TiendaBot/1.0)"

_NUM = r"(-?\d{1,3}(?:\.\d+)?)"
# Del más preciso (pin exacto) al más general.
_PATTERNS = [
    re.compile(rf"!3d{_NUM}!4d{_NUM}"),
    re.compile(rf"@{_NUM},{_NUM}"),
    re.compile(rf"[?&](?:q|query|ll|destination|daddr|center|saddr)={_NUM}(?:,|%2C){_NUM}", re.I),
    re.compile(rf"/(?:place|search|dir)/{_NUM},\+?{_NUM}"),
    re.compile(rf"center={_NUM}(?:,|%2C){_NUM}", re.I),
]


class MapsLinkError(Exception):
    """El enlace no sirve (mensaje pensado para mostrarse a la persona)."""


def _host_ok(host: str) -> bool:
    host = (host or "").lower()
    return (
        host in {"maps.app.goo.gl", "goo.gl", "g.co", "maps.google.com", "consent.google.com", "maps.gstatic.com"}
        or bool(re.fullmatch(r"(www\.|maps\.)?google\.[a-z.]{2,6}", host))
    )


def _valid(lat: float, lng: float):
    return -90 <= lat <= 90 and -180 <= lng <= 180 and not (lat == 0 and lng == 0)


def parse_coordinates(text: str):
    """(lat, lng) del texto de un enlace de Google Maps, o None."""
    for candidate in (text, unquote(text)):
        for pattern in _PATTERNS:
            m = pattern.search(candidate)
            if m:
                lat, lng = float(m.group(1)), float(m.group(2))
                if _valid(lat, lng):
                    return lat, lng
    return None


def parse_place_text(url: str) -> str:
    """Nombre o dirección escritos en `/maps/place/<texto>/` (puede venir vacío)."""
    m = re.search(r"/maps/place/([^/@?]+)", url)
    if not m:
        return ""
    text = unquote(m.group(1).replace("+", " ")).strip()
    return "" if re.fullmatch(r"-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?", text) else text


def _check_url(url: str):
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https") or not _host_ok(parsed.hostname):
        raise MapsLinkError("Pega un enlace de Google Maps (por ejemplo, el que sale en «Compartir»).")
    return parsed


def resolve(url: str):
    """Sigue el enlace y devuelve (lat, lng, url_final). Lanza MapsLinkError si no hay ubicación."""
    _check_url(url)
    current = url.strip()
    found = parse_coordinates(current)
    hops = 0
    while not found and hops <= MAX_REDIRECTS:
        _check_url(current)
        try:
            r = requests.get(current, allow_redirects=False, timeout=TIMEOUT, headers={"User-Agent": UA, "Accept-Language": "es"}, stream=True)
        except requests.RequestException:
            raise MapsLinkError("No pude abrir ese enlace. Revisa que sea correcto o escribe la dirección a mano.")
        try:
            if r.is_redirect or r.status_code in (301, 302, 303, 307, 308):
                nxt = urljoin(current, r.headers.get("Location", ""))
                q = parse_qs(urlparse(nxt).query)
                if urlparse(nxt).hostname == "consent.google.com" and q.get("continue"):
                    nxt = q["continue"][0]  # pantalla de cookies: el destino real va en «continue»
                current = nxt
                found = parse_coordinates(current)
                hops += 1
                continue
            body = r.raw.read(MAX_BODY, decode_content=True).decode("utf-8", "ignore") if r.status_code == 200 else ""
            found = parse_coordinates(body)  # las fichas de lugar traen «center=lat,lng» en su vista previa
            break
        finally:
            r.close()
    if not found:
        raise MapsLinkError("No encontré una ubicación en ese enlace. Abre el lugar en Google Maps, toca «Compartir» y copia el enlace.")
    return found[0], found[1], current


def _q6(value: float) -> str:
    return str(Decimal(str(value)).quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP))


def reverse_geocode(lat: float, lng: float):
    """Propuesta de dirección para esas coordenadas (o None si el servicio no responde o está apagado)."""
    base = getattr(settings, "GEOCODER_URL", "")
    if not base:
        return None
    try:
        r = requests.get(
            base, timeout=TIMEOUT,
            params={"format": "jsonv2", "lat": lat, "lon": lng, "addressdetails": 1, "accept-language": "es", "zoom": 18},
            headers={"User-Agent": getattr(settings, "GEOCODER_USER_AGENT", UA)},
        )
        r.raise_for_status()
        a = r.json().get("address") or {}
    except (requests.RequestException, ValueError):
        return None
    pick = lambda *keys: next((a[k] for k in keys if a.get(k)), "")  # noqa: E731
    postal = pick("postcode")
    return {
        "street": pick("road", "pedestrian", "footway", "residential"),
        "exterior_number": pick("house_number"),
        "neighborhood": pick("suburb", "neighbourhood", "quarter", "city_district"),
        "postal_code": postal if postal.isdigit() and len(postal) == 5 else "",
        "city": pick("city", "town", "village", "municipality", "county"),
        "state": pick("state"),
    }


def locate(url: str):
    lat, lng, final = resolve(url)
    return {
        "latitude": _q6(lat),
        "longitude": _q6(lng),
        "place_text": parse_place_text(final) or parse_place_text(url),
        "maps_url": f"https://www.google.com/maps/search/?api=1&query={_q6(lat)},{_q6(lng)}",
        "address": reverse_geocode(lat, lng),
    }
