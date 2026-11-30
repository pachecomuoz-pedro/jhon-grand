from allauth.account.signals import user_signed_up
from django.dispatch import receiver

from .services import ensure_customer


@receiver(user_signed_up)
def make_new_signup_a_customer(request, user, **kwargs):
    """Quien se registra solo (con correo o con Google) es un cliente.

    El personal y los transportistas NO se registran solos: los da de alta un
    administrador con las funciones de services.py.
    """
    ensure_customer(user)
