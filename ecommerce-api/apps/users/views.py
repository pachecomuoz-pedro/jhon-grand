from rest_framework import generics, status, viewsets
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from . import maps
from .emails import send_password_reset_email
from .google import GoogleNotConfigured, InvalidGoogleToken, verify_google_token
from apps.tienda.models import ConfiguracionTienda

from .models import Address, User
from .serializers import (
    AddressSerializer,
    GoogleLoginSerializer,
    LoginSerializer,
    LogoutSerializer,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    UserSerializer,
)
from .services import register_customer
from .tokens import issue_tokens, revoke_all_tokens


class ThrottledMixin:
    """Límite de intentos por IP en los endpoints públicos de autenticación."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class PublicAuthView(ThrottledMixin, APIView):
    authentication_classes = []
    permission_classes = [AllowAny]


class LoginView(ThrottledMixin, TokenObtainPairView):
    """POST {email, password} -> {access, refresh, user}"""

    serializer_class = LoginSerializer


class RegisterView(ThrottledMixin, generics.CreateAPIView):
    """POST {email, password, first_name, last_name?, phone?} -> {user, access, refresh}"""

    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = RegisterSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]  # multipart: lleva los documentos

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        body = {"user": UserSerializer(user).data, **issue_tokens(user)}
        return Response(body, status=status.HTTP_201_CREATED)


class LogoutView(PublicAuthView):
    """POST {refresh}: invalida ese refresh token (no necesita access vigente)."""

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            RefreshToken(serializer.validated_data["refresh"]).blacklist()
        except TokenError:
            return Response({"detail": "Token inválido o ya cerrado."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(status=status.HTTP_204_NO_CONTENT)


class GoogleLoginView(PublicAuthView):
    """POST {id_token}: id_token que entrega Google Identity Services (web) o el SDK móvil.

    Si el correo no existe se crea un Cliente; si existe, se inicia sesión en esa cuenta.
    """

    def post(self, request):
        serializer = GoogleLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            info = verify_google_token(serializer.validated_data["id_token"])
        except GoogleNotConfigured:
            return Response(
                {"detail": "El inicio de sesión con Google no está configurado."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except InvalidGoogleToken:
            return Response({"detail": "Token de Google inválido."}, status=status.HTTP_401_UNAUTHORIZED)

        email = info["email"].strip().lower()
        user = User.objects.filter(email__iexact=email).first()
        if user is None:
            user = register_customer(
                email=email,
                pending=ConfiguracionTienda.load().require_customer_approval,
                email_verified=True,  # Google ya verificó el correo
                first_name=(info.get("given_name") or "")[:150],
                last_name=(info.get("family_name") or "")[:150],
            )
        elif not user.is_active:
            return Response({"detail": "La cuenta está desactivada."}, status=status.HTTP_401_UNAUTHORIZED)
        return Response({"user": UserSerializer(user).data, **issue_tokens(user)})


class MeView(generics.RetrieveUpdateAPIView):
    """GET/PATCH del perfil propio (nombre y teléfono; el correo y los roles no se editan)."""

    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return self.request.user


class PasswordChangeView(APIView):
    """POST {old_password, new_password}: cierra las demás sesiones y devuelve tokens nuevos."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password", "updated_at"])
        revoke_all_tokens(user)
        return Response(issue_tokens(user))


class PasswordResetRequestView(PublicAuthView):
    """POST {email}: responde siempre igual para no revelar qué correos existen."""

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user is not None:
            send_password_reset_email(user)
        return Response({"detail": "Si el correo está registrado, te enviaremos las instrucciones."})


class PasswordResetConfirmView(PublicAuthView):
    """POST {uid, token, new_password}"""

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password", "updated_at"])
        revoke_all_tokens(user)
        return Response({"detail": "Contraseña actualizada. Ya puedes iniciar sesión."})


class MapsResolveView(APIView):
    """POST {url}: ubicación (y propuesta de dirección) a partir de un enlace de Google Maps."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "maps"

    def post(self, request):
        url = str(request.data.get("url", "")).strip()[:2000]
        if not url:
            return Response({"detail": "Pega el enlace de Google Maps."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(maps.locate(url))
        except maps.MapsLinkError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class AddressViewSet(viewsets.ModelViewSet):
    """CRUD de las direcciones propias. DELETE desactiva la dirección (los pedidos
    viejos conservan su copia)."""

    permission_classes = [IsAuthenticated]
    serializer_class = AddressSerializer
    pagination_class = None

    def get_queryset(self):
        return Address.objects.filter(customer__user=self.request.user, is_active=True)

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save()
