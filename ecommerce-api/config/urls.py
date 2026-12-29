from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve

def cached_media(request, path, document_root=None):
    """Archivos subidos con caché larga: cada subida recibe un nombre nuevo, así que nunca cambian."""
    response = serve(request, path, document_root=document_root)
    response["Cache-Control"] = "public, max-age=31536000, immutable"
    return response


urlpatterns = [
    path(settings.DJANGO_ADMIN_URL, admin.site.urls),
    path("accounts/", include("allauth.urls")),
    path("api/auth/", include("apps.users.urls")),
    path("api/tienda/", include("apps.tienda.urls")),
    path("api/catalogo/", include("apps.catalogo.urls")),
    path("api/landing/", include("apps.landing.urls")),
    path("api/pedidos/", include("apps.pedidos.urls")),
    path("api/pagos/", include("apps.pagos.urls")),
    path("api/notificaciones/", include("apps.notificaciones.urls")),
    path("api/promociones/", include("apps.promociones.urls")),
]

# En desarrollo Django sirve los archivos subidos; en producción lo hace el almacenamiento (S3/R2).
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

# Producción en Docker: sirve los archivos subidos mientras no se use S3/R2.
elif settings.SERVE_MEDIA:
    urlpatterns += [
        re_path(r"^media/(?P<path>.*)$", cached_media, {"document_root": settings.MEDIA_ROOT}),
    ]
