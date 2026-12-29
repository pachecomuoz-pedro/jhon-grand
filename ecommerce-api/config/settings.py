"""Configuración de Django.

Todo lo que cambia entre tiendas/despliegues sale de variables de entorno (.env).
El código es el mismo para todas las tiendas.
"""
import sys
from datetime import timedelta
from pathlib import Path

import environ
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env()
environ.Env.read_env(BASE_DIR / ".env")

# --------------------------------------------------------------------------- #
# Núcleo
# --------------------------------------------------------------------------- #
DEBUG = env.bool("DEBUG", default=False)

_INSECURE_KEY = "insecure-dev-key"
SECRET_KEY = env("SECRET_KEY", default=_INSECURE_KEY)
if not DEBUG and SECRET_KEY == _INSECURE_KEY:
    raise ImproperlyConfigured(
        "Define SECRET_KEY en tu archivo .env (o activa DEBUG=True solo en desarrollo)."
    )

ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=[])

# Detrás de un proxy (Caddy en Docker): confía en los encabezados X-Forwarded-* que él pone.
# Así las URLs absolutas (logo, imágenes) salen con el dominio y https reales de la tienda.
if env.bool("TRUST_PROXY", default=False):
    USE_X_FORWARDED_HOST = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# Cookies solo por https (activar en producción con dominio y certificado).
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = env.bool("COOKIE_SECURE", default=False)
CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=[])

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sites",
    # Login (correo + Google)
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
    # API
    "corsheaders",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    # Apps del proyecto
    "apps.core",
    "apps.users",
    "apps.tienda",
    "apps.catalogo",
    "apps.pedidos",
    "apps.pagos",
    "apps.notificaciones",
    "apps.promociones",
    "apps.landing",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    # (WhiteNoise se inserta debajo si SERVE_STATIC=True)
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

# Sirve los estáticos del admin de Django desde la propia app (producción en Docker).
SERVE_STATIC = env.bool("SERVE_STATIC", default=False)
if SERVE_STATIC:
    MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")

# Ruta del admin de Django (solo para el dueño de la plataforma). En Docker es
# "django-admin/" porque /admin/ le pertenece al panel de la tienda (Next.js).
DJANGO_ADMIN_URL = env("DJANGO_ADMIN_URL", default="admin/")
# Servir los archivos subidos desde Django (hasta migrar a S3/R2).
SERVE_MEDIA = env.bool("SERVE_MEDIA", default=False)

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# --------------------------------------------------------------------------- #
# Base de datos (una por tienda, definida en el .env de cada despliegue)
# --------------------------------------------------------------------------- #
if env("DATABASE_URL", default=""):
    DATABASES = {"default": env.db("DATABASE_URL")}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

if DATABASES["default"]["ENGINE"].endswith("mysql"):  # MariaDB / MySQL
    DATABASES["default"].setdefault("OPTIONS", {}).update(
        {"charset": "utf8mb4", "init_command": "SET sql_mode='STRICT_TRANS_TABLES'"}
    )
    DATABASES["default"]["CONN_MAX_AGE"] = 60

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --------------------------------------------------------------------------- #
# Usuarios y autenticación
# --------------------------------------------------------------------------- #
AUTH_USER_MODEL = "users.User"
SITE_ID = 1

AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LOGIN_REDIRECT_URL = "/"
ACCOUNT_LOGOUT_REDIRECT_URL = "/"

# django-allauth: el correo es el identificador, no hay username.
ACCOUNT_LOGIN_METHODS = {"email"}
ACCOUNT_SIGNUP_FIELDS = ["email*", "password1*", "password2*"]
ACCOUNT_USER_MODEL_USERNAME_FIELD = None
ACCOUNT_EMAIL_VERIFICATION = env("ACCOUNT_EMAIL_VERIFICATION", default="optional")

# Login con Google: queda preparado y se activa solo si el .env trae las credenciales.
GOOGLE_CLIENT_ID = env("GOOGLE_CLIENT_ID", default="")
GOOGLE_CLIENT_SECRET = env("GOOGLE_CLIENT_SECRET", default="")

SOCIALACCOUNT_PROVIDERS = {
    "google": {
        "SCOPE": ["profile", "email"],
        "AUTH_PARAMS": {"access_type": "online"},
    }
}
if GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET:
    SOCIALACCOUNT_PROVIDERS["google"]["APP"] = {
        "client_id": GOOGLE_CLIENT_ID,
        "secret": GOOGLE_CLIENT_SECRET,
        "key": "",
    }

EMAIL_HOST = env("EMAIL_HOST", default="")
EMAIL_BACKEND = env(
    "EMAIL_BACKEND",
    default="django.core.mail.backends.smtp.EmailBackend"
    if EMAIL_HOST
    else "django.core.mail.backends.console.EmailBackend",
)
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
# Puerto 465 = SSL directo (Hostinger, etc.); 587 = STARTTLS. Django no admite ambos a la vez.
EMAIL_USE_SSL = env.bool("EMAIL_USE_SSL", default=EMAIL_PORT == 465) if env("EMAIL_USE_SSL", default="") else EMAIL_PORT == 465
EMAIL_USE_TLS = False if EMAIL_USE_SSL else env.bool("EMAIL_USE_TLS", default=True)
EMAIL_TIMEOUT = 20

# --------------------------------------------------------------------------- #
# Internacionalización y archivos estáticos
# --------------------------------------------------------------------------- #
LANGUAGE_CODE = "es-mx"
TIME_ZONE = "America/Mexico_City"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# Archivos subidos (logo, banners...). En producción irán a S3/R2 (django-storages).
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"
# Documentos de clientes (fiscales/sanitarios): FUERA de MEDIA_ROOT para que nunca se sirvan públicamente.
PRIVATE_ROOT = Path(env("PRIVATE_ROOT", default=str(BASE_DIR / "private")))

# --------------------------------------------------------------------------- #
# API
# --------------------------------------------------------------------------- #
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",  # admin de Django
    ],
    "DEFAULT_THROTTLE_RATES": {"auth": env("AUTH_THROTTLE_RATE", default="20/min"), "maps": env("MAPS_THROTTLE_RATE", default="30/hour")},
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
}

# --------------------------------------------------------------------------- #
# JWT, CORS y correo del front
# --------------------------------------------------------------------------- #
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=env.int("JWT_ACCESS_MINUTES", default=15)),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=env.int("JWT_REFRESH_DAYS", default=7)),
    "ROTATE_REFRESH_TOKENS": True,  # cada refresh entrega uno nuevo...
    "BLACKLIST_AFTER_ROTATION": True,  # ...e invalida el anterior
    "UPDATE_LAST_LOGIN": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# Orígenes del front (React/Next.js) que pueden llamar a la API desde el navegador.
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=["http://localhost:3000"])

# Base de los enlaces de los correos (restablecer contraseña).
FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:3000")

# Stripe (pago con tarjeta). Sin STRIPE_SECRET_KEY la tienda no ofrece pago con tarjeta.
# La tarjeta nunca pasa por este servidor: el navegador la envía directo a Stripe.
STRIPE_SECRET_KEY = env("STRIPE_SECRET_KEY", default="")
STRIPE_PUBLISHABLE_KEY = env("STRIPE_PUBLISHABLE_KEY", default="")
STRIPE_WEBHOOK_SECRET = env("STRIPE_WEBHOOK_SECRET", default="")
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="no-reply@localhost")

# Correos de pedidos/pagos: se envían en un hilo aparte para que el cliente no espere al servidor SMTP.
# En las pruebas se envían en el acto (así se pueden revisar).
NOTIFY_EMAIL_ASYNC = env.bool("NOTIFY_EMAIL_ASYNC", default="test" not in sys.argv)

# Login con Google desde el front/app: audiencias aceptadas del id_token
# (el cliente web y, si aplica, los de Android/iOS).
GOOGLE_CLIENT_IDS = [
    cid for cid in [GOOGLE_CLIENT_ID, *env.list("GOOGLE_EXTRA_CLIENT_IDS", default=[])] if cid
]


# --- Direcciones por enlace de Google Maps -----------------------------------------------------
# Con las coordenadas del enlace se propone calle/colonia/C.P. usando un geocodificador inverso.
# Por defecto OpenStreetMap (Nominatim, gratis, uso moderado). Vacío = no proponer dirección,
# solo guardar la ubicación. Para mucho volumen, usa un servicio propio o de pago.
GEOCODER_URL = env("GEOCODER_URL", default="https://nominatim.openstreetmap.org/reverse")
GEOCODER_USER_AGENT = env("GEOCODER_USER_AGENT", default="TiendaEcommerce/1.0 (direcciones de entrega)")
