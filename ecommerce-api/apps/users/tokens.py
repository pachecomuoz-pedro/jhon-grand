from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken


def issue_tokens(user):
    """Par de tokens para un usuario. Los roles van como dato informativo para la interfaz:
    los permisos reales se revisan siempre en el servidor, nunca con este dato."""
    refresh = RefreshToken.for_user(user)
    refresh["roles"] = user.role_names
    return {"refresh": str(refresh), "access": str(refresh.access_token)}


def revoke_all_tokens(user):
    """Cierra todas las sesiones del usuario (cambio o restablecimiento de contraseña)."""
    for outstanding in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=outstanding)
