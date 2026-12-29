"""Lectura, validación y presentación del contenido de la landing."""
import re
from urllib.parse import parse_qs, urlparse

from django.core.exceptions import ValidationError

from .defaults import DEFAULTS
from .models import LandingAsset, LandingSection
from .schema import BY_KEY, KEYS, SECTIONS

LINK_PREFIXES = ("/", "#", "http://", "https://", "tel:", "mailto:")
EMPTY = object()


# --- Enlaces de video ----------------------------------------------------------------

def parse_video_url(url: str):
    """('youtube'|'vimeo', id) para los enlaces que se pueden incrustar; None si no."""
    try:
        u = urlparse(url.strip())
    except ValueError:
        return None
    host = (u.hostname or "").lower().removeprefix("www.").removeprefix("m.")
    if u.scheme not in ("http", "https"):
        return None
    if host == "youtu.be":
        vid = u.path.strip("/").split("/")[0]
    elif host in ("youtube.com", "youtube-nocookie.com"):
        if u.path == "/watch":
            vid = (parse_qs(u.query).get("v") or [""])[0]
        else:
            m = re.match(r"^/(?:embed|shorts|live)/([^/?]+)", u.path)
            vid = m.group(1) if m else ""
        if vid and re.fullmatch(r"[\w-]{6,20}", vid):
            return ("youtube", vid)
        return None
    elif host in ("vimeo.com", "player.vimeo.com"):
        m = re.search(r"/(\d{5,12})(?:$|[/?])", u.path + "/")
        return ("vimeo", m.group(1)) if m else None
    else:
        return None
    return ("youtube", vid) if vid and re.fullmatch(r"[\w-]{6,20}", vid) else None


def embed_url(provider: str, vid: str) -> str:
    if provider == "youtube":
        return f"https://www.youtube-nocookie.com/embed/{vid}?rel=0"
    return f"https://player.vimeo.com/video/{vid}"


# --- Validación ----------------------------------------------------------------------

def _asset(value, kind, path):
    try:
        asset_id = int(value)
    except (TypeError, ValueError):
        raise ValidationError(f"{path}: archivo no válido.")
    asset = LandingAsset.objects.filter(pk=asset_id, kind=kind).first()
    if not asset:
        raise ValidationError(f"{path}: el archivo ya no existe; súbelo de nuevo.")
    return asset_id


def clean_field(field, value, path):
    t, label = field["type"], f'{path} > {field["label"]}' if path else field["label"]
    if t in ("text", "textarea", "link", "select"):
        s = "" if value is None else str(value)
        s = s.strip() if t == "textarea" else " ".join(s.split())
        if t == "textarea":
            s = "\n".join(line.rstrip() for line in s.splitlines())
        if len(s) > field.get("max_length", 400):
            raise ValidationError(f"{label}: máximo {field.get('max_length', 400)} caracteres.")
        if t == "link" and s and (not s.startswith(LINK_PREFIXES) or s.startswith("//")):
            raise ValidationError(f"{label}: usa una ruta (/tienda), un ancla (#contacto) o una dirección https://…")
        if t == "select" and s and s not in {o["value"] for o in field["options"]}:
            raise ValidationError(f"{label}: opción no válida.")
        return s
    if t == "image":
        if not value:
            return None
        return {"asset": _asset(value.get("asset") if isinstance(value, dict) else None, "image", label)}
    if t == "video":
        if not value:
            return None
        if not isinstance(value, dict):
            raise ValidationError(f"{label}: video no válido.")
        if value.get("asset"):
            return {"asset": _asset(value["asset"], "video", label)}
        url = str(value.get("url") or "").strip()
        if not url:
            return None
        if not parse_video_url(url):
            raise ValidationError(f"{label}: usa un enlace de YouTube o Vimeo, o sube un archivo MP4.")
        return {"url": url}
    if t == "list":
        if value in (None, ""):
            return []
        if not isinstance(value, list):
            raise ValidationError(f"{label}: lista no válida.")
        if len(value) > field["max_items"]:
            raise ValidationError(f"{label}: máximo {field['max_items']} elementos.")
        out = []
        for i, raw in enumerate(value, 1):
            if not isinstance(raw, dict):
                raise ValidationError(f"{label} {i}: elemento no válido.")
            item = {f["name"]: clean_field(f, raw.get(f["name"]), f"{label} {i}") for f in field["fields"]}
            if any(v not in ("", None, []) for v in item.values()):  # se descartan los renglones vacíos
                out.append(item)
        return out
    raise ValidationError(f"{label}: tipo desconocido.")


def clean_data(key, data):
    if not isinstance(data, dict):
        raise ValidationError("El contenido debe ser un objeto.")
    section = BY_KEY[key]
    return {f["name"]: clean_field(f, data.get(f["name"]), section["title"]) for f in section["fields"]}


# --- Lectura -------------------------------------------------------------------------

def effective_sections():
    """[{key, enabled, order, data, customized}] de todas las secciones, en su orden."""
    rows = {r.key: r for r in LandingSection.objects.all()}
    out = []
    for i, key in enumerate(KEYS):
        row = rows.get(key)
        d = DEFAULTS[key]
        out.append({
            "key": key,
            "enabled": row.enabled if row else d["enabled"],
            "order": row.order if row else i,
            "data": {**d["data"], **row.data} if row else d["data"],
            "customized": row is not None,
        })
    out.sort(key=lambda s: (s["order"], KEYS.index(s["key"])))
    return out


def _collect_ids(fields, data, ids):
    for f in fields:
        v = data.get(f["name"])
        if f["type"] in ("image", "video") and isinstance(v, dict) and v.get("asset"):
            ids.add(v["asset"])
        elif f["type"] == "list" and isinstance(v, list):
            for item in v:
                if isinstance(item, dict):
                    _collect_ids(f["fields"], item, ids)


def _present_fields(fields, data, assets, request, admin):
    out = {}
    for f in fields:
        v = data.get(f["name"])
        t = f["type"]
        if t == "image":
            a = assets.get(v.get("asset")) if isinstance(v, dict) else None
            url = request.build_absolute_uri(a.file.url) if a and request else (a.file.url if a else None)
            out[f["name"]] = ({"asset": a.pk, "url": url} if a else None) if admin else url
            if not admin and a and a.file_small:
                small = request.build_absolute_uri(a.file_small.url) if request else a.file_small.url
                out[f["name"] + "_srcset"] = f"{small} 640w, {url} 1600w"
        elif t == "video":
            if isinstance(v, dict) and v.get("asset"):
                a = assets.get(v["asset"])
                url = (request.build_absolute_uri(a.file.url) if request else a.file.url) if a else None
                out[f["name"]] = ({"asset": a.pk, "url": url} if admin else {"provider": "file", "src": url}) if a else None
            elif isinstance(v, dict) and v.get("url"):
                parsed = parse_video_url(v["url"])
                if admin:
                    out[f["name"]] = {"url": v["url"]}
                else:
                    out[f["name"]] = {"provider": parsed[0], "src": embed_url(*parsed)} if parsed else None
            else:
                out[f["name"]] = None
        elif t == "list":
            out[f["name"]] = [
                _present_fields(f["fields"], item, assets, request, admin) for item in (v or []) if isinstance(item, dict)
            ]
        else:
            out[f["name"]] = v if v is not None else ""
    return out


def present(sections, request, admin=False):
    ids = set()
    for s in sections:
        _collect_ids(BY_KEY[s["key"]]["fields"], s["data"], ids)
    assets = {a.pk: a for a in LandingAsset.objects.filter(pk__in=ids)}
    result = []
    for s in sections:
        item = {"key": s["key"], "data": _present_fields(BY_KEY[s["key"]]["fields"], s["data"], assets, request, admin)}
        if admin:
            item.update(title=BY_KEY[s["key"]]["title"], enabled=s["enabled"], order=s["order"], customized=s["customized"])
        result.append(item)
    return result


def public_sections(request):
    return present([s for s in effective_sections() if s["enabled"]], request)


# --- Escritura -----------------------------------------------------------------------

def save_section(key, *, enabled=EMPTY, data=EMPTY):
    current = next(s for s in effective_sections() if s["key"] == key)
    row, _ = LandingSection.objects.get_or_create(
        key=key, defaults={"enabled": current["enabled"], "order": current["order"], "data": current["data"]},
    )
    if enabled is not EMPTY:
        row.enabled = bool(enabled)
    if data is not EMPTY:
        row.data = clean_data(key, data)
    row.save()
    return row


def save_order(keys):
    if sorted(keys) != sorted(KEYS):
        raise ValidationError("Envía todas las secciones, cada una una sola vez.")
    current = {s["key"]: s for s in effective_sections()}
    for position, key in enumerate(keys):
        row, _ = LandingSection.objects.get_or_create(
            key=key, defaults={"enabled": current[key]["enabled"], "data": current[key]["data"]},
        )
        row.order = position
        row.save(update_fields=["order", "updated_at"])
