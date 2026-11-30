from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode


def send_password_reset_email(user):
    from apps.tienda.models import ConfiguracionTienda  # import tardío: evita acoplar apps

    store_name = ConfiguracionTienda.load().name
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    link = f"{settings.FRONTEND_URL.rstrip('/')}/restablecer-contrasena?uid={uid}&token={token}"
    send_mail(
        subject=f"Restablece tu contraseña de {store_name}",
        message=(
            f"Hola {user.first_name or ''}\n\n"
            f"Recibimos una solicitud para restablecer tu contraseña en {store_name}.\n"
            f"Entra a este enlace para elegir una nueva:\n\n{link}\n\n"
            "Si no fuiste tú, ignora este mensaje: tu contraseña no cambiará."
        ).strip(),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
    )
