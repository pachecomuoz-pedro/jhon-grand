"""Búsqueda tolerante: ignora acentos y mayúsculas, acepta lo que el cliente va escribiendo
(«aspir» → Aspirina) y perdona errores de tecleo («aspiiir» → Aspirina).

El catálogo de una tienda es chico, así que se arma un índice en memoria (nombre, marca y
sustancia activa de los productos visibles) y se refresca solo cada pocos segundos o cuando
cambia un producto. No depende de extensiones de la base de datos.
"""
import re
import time
import unicodedata
from difflib import SequenceMatcher

from django.db.models import Min, Q
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .models import Product, ProductVariant

TTL_SECONDS = 30
MIN_SIMILARITY = 0.68

_cache: dict = {"at": 0.0, "entries": []}


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "")
    return "".join(c for c in text if not unicodedata.combining(c)).lower()


def tokens(text: str) -> list[str]:
    return [t for t in re.split(r"[^a-z0-9]+", normalize(text)) if t]


def _entries() -> list[dict]:
    if time.monotonic() - _cache["at"] > TTL_SECONDS:
        rows = (
            Product.objects.filter(is_active=True, category__is_active=True)
            .annotate(_min=Min("variants__price", filter=Q(variants__is_active=True)))
            .filter(_min__isnull=False)
            .values("id", "name", "brand", "active_substance", "laboratory")
        )
        labels: dict[int, list[str]] = {}
        for pid, options in ProductVariant.objects.filter(is_active=True).values_list("product_id", "options"):
            labels.setdefault(pid, []).extend(str(v) for v in (options or {}).values())
        _cache["entries"] = [
            {
                "id": r["id"],
                "name": r["name"],
                "brand": r["brand"],
                "substance": r["active_substance"],
                "name_tokens": tokens(r["name"]),
                "other_tokens": tokens(f'{r["brand"]} {r["active_substance"]} {r["laboratory"]} {" ".join(labels.get(r["id"], []))}'),
            }
            for r in rows
        ]
        _cache["at"] = time.monotonic()
    return _cache["entries"]


def invalidate() -> None:
    _cache["at"] = 0.0


def _token_score(q: str, candidates: list[str]) -> float:
    """Qué tan bien coincide una palabra escrita con las del producto (0 a 1)."""
    best = 0.0
    for c in candidates:
        if c == q:
            return 1.0
        if c.startswith(q):
            best = max(best, 0.95)  # lo que va escribiendo
            continue
        if len(q) < 3:
            continue
        # error de tecleo: se compara contra la palabra completa y contra su inicio del mismo largo
        ratio = SequenceMatcher(None, q, c).ratio()
        for n in (len(q) - 1, len(q), len(q) + 1):
            ratio = max(ratio, SequenceMatcher(None, q, c[:n]).ratio() * 0.95)
        if ratio >= MIN_SIMILARITY:
            best = max(best, ratio * 0.9)
    return best


def _score(q_tokens: list[str], entry: dict, last_is_prefix: bool) -> float:
    total = 0.0
    for i, q in enumerate(q_tokens):
        s = _token_score(q, entry["name_tokens"])
        s = max(s, _token_score(q, entry["other_tokens"]) * 0.97)
        if s == 0.0:
            return 0.0  # todas las palabras deben coincidir con algo
        total += s
    return total / len(q_tokens)


def rank(text: str, limit: int | None = None) -> list[dict]:
    """Productos que se parecen a lo escrito, del más al menos parecido: [{**entrada, 'score'}]."""
    q_tokens = tokens(text)
    if not q_tokens:
        return []
    scored = []
    for e in _entries():
        s = _score(q_tokens, e, True)
        if s > 0:
            scored.append({**e, "score": round(s, 4)})
    scored.sort(key=lambda e: (-e["score"], e["name"]))
    return scored[:limit] if limit else scored


def variant_matches(q_tokens: list[str], label: str) -> int:
    """Cuántas palabras escritas coinciden (por inicio) con las de la variante («400 mg / 10 cápsulas»)."""
    label_tokens = tokens(label)
    return sum(1 for q in q_tokens if any(t.startswith(q) for t in label_tokens))


@receiver([post_save, post_delete], sender=Product)
@receiver([post_save, post_delete], sender=ProductVariant)
def _refresh(**_):
    invalidate()
