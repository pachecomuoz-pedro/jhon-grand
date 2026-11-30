"""Verificación del id_token de Google (login desde el front web o la app móvil)."""
from django.conf import settings


class GoogleNotConfigured(Exception):
    pass


class InvalidGoogleToken(Exception):
    pass


def verify_google_token(raw_token):
    """Devuelve los datos del usuario de Google si el token es auténtico y su correo verificado."""
    if not settings.GOOGLE_CLIENT_IDS:
        raise GoogleNotConfigured()

    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    try:
        info = id_token.verify_oauth2_token(
            raw_token, google_requests.Request(), audience=settings.GOOGLE_CLIENT_IDS
        )
    except ValueError as exc:
        raise InvalidGoogleToken(str(exc)) from exc
    if not info.get("email") or not info.get("email_verified"):
        raise InvalidGoogleToken("El correo de Google no está verificado.")
    return info
