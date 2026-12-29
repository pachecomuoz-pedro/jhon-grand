# Backend (Django + DRF)

API de la tienda. **Un código, una base de datos y un `.env` por tienda.**
Esta carpeta es `ecommerce_back` (el nombre de la carpeta no importa; solo debe estar junto a `ecommerce_front` y `ecommerce_deploy` si usas Docker).

> Guía completa de cómo conseguir las llaves de Stripe: [Pagos con Stripe](#pagos-con-stripe).

## Contenido

- [Qué incluye](#qué-incluye)
- [Arranque local (desarrollo)](#arranque-local-desarrollo)
- [Variables del `.env`](#variables-del-env)
- [Pagos con Stripe](#pagos-con-stripe)
- [Roles y permisos](#roles-y-permisos)
- [API](#api)
- [Comandos útiles](#comandos-útiles)
- [Pruebas](#pruebas)
- [Notas de base de datos](#notas-de-base-de-datos)
- [Producción](#producción)

## Qué incluye

| App | Qué hace |
|---|---|
| `apps/users` | Usuarios con correo, roles (Grupos), perfiles, direcciones, login JWT, Google, equipo del personal |
| `apps/tienda` | Configuración de la tienda (nombre, tema, módulos, envío), banners, config pública para el front |
| `apps/catalogo` | Categorías, productos con variantes, imágenes, inventario con historial |
| `apps/pedidos` | Carrito, checkout, pedidos y estados, estadísticas de ventas |
| `apps/pagos` | Pagos con tarjeta (Stripe): tarjetas guardadas, historial de pagos, reembolsos, webhook |
| `apps/promociones` | Cupones, descuentos automáticos para todos y regalos por compra («compra 3 y llévate un producto») |
| `apps/notificaciones` | Avisos en la campana de la tienda, avisos personalizados del administrador y correos de pedidos/pagos con la marca de la tienda |

Stack: Django 5 + Django REST Framework, JWT (simplejwt), django-allauth. SQLite en desarrollo, MariaDB en producción.

## Arranque local (desarrollo)

Requisitos: Python 3.12+.

```bash
cd ecommerce_back
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt      # incluye stripe

cp .env.example .env                 # Windows: copy .env.example .env
```

El `.env.example` ya funciona para desarrollo (usa SQLite y manda los correos a la consola). Después:

```bash
python manage.py makemigrations users tienda catalogo pedidos pagos   # solo si aún no hay migraciones
python manage.py migrate
python manage.py create_roles          # crea los roles y sus permisos (córrelo cada vez que cambie roles.py)
python manage.py createsuperuser       # tu usuario para /admin/ (y para entrar al panel de la tienda)
python manage.py runserver             # http://127.0.0.1:8000
```

- `http://127.0.0.1:8000/api/tienda/config/` — JSON público de la tienda (si responde, el backend está vivo).
- `http://127.0.0.1:8000/admin/` — admin de Django (tú como dueño de la plataforma).
- Los correos (registro, recuperar contraseña) salen **en la consola** donde corre `runserver`.
- El front se levanta aparte (ver `ecommerce_front/README.md`) y apunta a `http://localhost:8000`.

**Para que el super-usuario entre al panel `/admin` del front**, dale el rol Administrador: en `/admin/` → Usuarios → tu usuario → Grupos → «Administrador». (También puedes crear personal desde el panel de la tienda, sección *Equipo*.)

## Variables del `.env`

El archivo vive en la raíz del backend (junto a `manage.py`). **Nunca lo subas a git.**
En Docker no lo editas aquí: lo genera `./scripts/tienda.sh instalar` (ver `ecommerce_deploy`).

| Variable | Ejemplo en desarrollo | Para qué sirve / cómo obtenerla |
|---|---|---|
| `SECRET_KEY` | cualquier texto largo | Firma sesiones y tokens. En producción debe ser única y secreta: `python -c "import secrets; print(secrets.token_urlsafe(50))"` |
| `DEBUG` | `True` | `True` solo en tu computadora. En producción `False` |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Dominios con los que se puede abrir el backend, separados por coma |
| `CSRF_TRUSTED_ORIGINS` | *(vacío)* | En producción: `https://tudominio.com` |
| `DATABASE_URL` | *(vacío = SQLite)* | `mysql://usuario:clave@localhost:3306/tienda` para MariaDB (requiere `pip install -r requirements-prod.txt`) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | Dónde corre el front (el navegador solo puede llamar a la API desde ahí) |
| `FRONTEND_URL` | `http://localhost:3000` | Base de los enlaces de los correos (restablecer contraseña) |
| `JWT_ACCESS_MINUTES` / `JWT_REFRESH_DAYS` | `15` / `7` | Duración de la sesión |
| `AUTH_THROTTLE_RATE` | `20/min` | Intentos de login/registro por IP |
| `ACCOUNT_EMAIL_VERIFICATION` | `optional` | `mandatory` en producción si quieres exigir verificar el correo |
| `EMAIL_BACKEND` | `...console.EmailBackend` | En desarrollo imprime los correos en consola |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS` | *(vacío)* | Correo real (SMTP). Si `EMAIL_HOST` tiene valor se usa SMTP. Los datos te los da tu proveedor (Gmail, Brevo, SES…) |
| `DEFAULT_FROM_EMAIL` | `no-reply@mitienda.com` | Remitente de los correos |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | *(vacío = desactivado)* | Login con Google: Google Cloud Console → APIs y servicios → Credenciales. URI de redirección: `https://TU-DOMINIO/accounts/google/login/callback/` |
| `GOOGLE_EXTRA_CLIENT_IDS` | *(vacío)* | Ids de Android/iOS (app móvil), separados por coma |
| `STRIPE_SECRET_KEY` | `sk_test_...` | Llave **secreta** de Stripe. Nunca sale del servidor. Ver [Pagos con Stripe](#pagos-con-stripe) |
| `STRIPE_PUBLISHABLE_KEY` | `pk_test_...` | Llave **publicable** de Stripe (pública por diseño; el backend se la entrega al front) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` | Secreto para verificar que los avisos del webhook vienen de Stripe |
| `TRUST_PROXY`, `COOKIE_SECURE`, `SERVE_STATIC`, `SERVE_MEDIA`, `DJANGO_ADMIN_URL` | *(no se usan en local)* | Solo producción; Docker los configura solo |

Si `STRIPE_SECRET_KEY` o `STRIPE_PUBLISHABLE_KEY` están vacías, **la opción «Tarjeta» simplemente no aparece** en el checkout.

## Pagos con Stripe

### Cómo funciona

1. El cliente elige «Tarjeta» en el checkout → se crea el pedido (pendiente, inventario apartado).
2. El front pide `POST /api/pagos/orders/<número>/pay/` → el backend crea el cobro en Stripe y devuelve un `client_secret`.
3. El navegador confirma el pago **directo con Stripe** (Stripe.js). Los datos de la tarjeta nunca pasan por tu servidor.
4. El backend consulta a Stripe el resultado real (`confirm/` y el **webhook**) y marca el pedido como pagado.
5. Se guarda cada intento en `Payment` (historial), y las tarjetas que el cliente decida guardar en `SavedCard` (solo marca, últimos 4, vencimiento y un token de Stripe).
6. Cancelar un pedido sin pagar cancela el cobro; cancelar uno pagado lo **reembolsa solo**. El Administrador también puede reembolsar (total o parcial) desde el panel.
7. Los pedidos con tarjeta sin pagar se cancelan a los 60 minutos con el comando `expire_card_orders` (programarlo con cron, ver abajo).

### Conseguir las llaves (modo de prueba, para desarrollo)

No necesitas dominio, servidor ni activar tu negocio para probar.

1. Crea una cuenta en <https://dashboard.stripe.com/register> y confirma tu correo.
2. En el Dashboard asegúrate de estar en **modo de prueba** (interruptor «Test mode» / «Entorno de pruebas» arriba a la derecha). Todo lo de prueba usa dinero ficticio.
3. Abre **Developers → API keys** (*Desarrolladores → Claves de API*). Los menús de Stripe cambian de lugar de vez en cuando; si no lo encuentras, usa el buscador del Dashboard («API keys»).
   - **Publishable key** (empieza con `pk_test_`) → `STRIPE_PUBLISHABLE_KEY`
   - **Secret key** (empieza con `sk_test_`; pulsa «Reveal») → `STRIPE_SECRET_KEY`
4. Activa las tarjetas: **Settings → Payment methods** (*Configuración → Métodos de pago*) y verifica que **Cards** esté activado.
5. **Webhook en local** (`STRIPE_WEBHOOK_SECRET`). Stripe no puede llamar a `localhost`, así que usa el Stripe CLI:
   1. Instálalo: <https://docs.stripe.com/stripe-cli> (macOS: `brew install stripe/stripe-cli/stripe`; Windows: descarga el `.exe` o usa `scoop install stripe`).
   2. `stripe login` (abre el navegador para autorizar).
   3. En una terminal aparte déjalo corriendo:
      ```bash
      stripe listen --forward-to localhost:8000/api/pagos/webhook/
      ```
   4. Al arrancar imprime `Ready! Your webhook signing secret is whsec_...` → ese valor es tu `STRIPE_WEBHOOK_SECRET` **de desarrollo**.
6. Pon las tres variables en el `.env` y **reinicia `runserver`** (Django solo lee el `.env` al arrancar).

```dotenv
STRIPE_SECRET_KEY=sk_test_xxxxxxxxxxxxxxxx
STRIPE_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxxxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxxxxxx
```

> El webhook es una **red de seguridad**: sin él, el pago igual se confirma porque después de pagar el front llama a `confirm/`. Pero con el webhook se cubren casos como que el cliente cierre el navegador justo al pagar, y los reembolsos hechos desde el Dashboard de Stripe.

**Tarjetas de prueba** (cualquier fecha futura, cualquier CVC):

| Número | Resultado |
|---|---|
| `4242 4242 4242 4242` | Pago aprobado |
| `4000 0027 6000 3184` | Pide verificación 3D Secure |
| `4000 0000 0000 9995` | Rechazada (fondos insuficientes) |
| `4000 0000 0000 0002` | Rechazada (genérica) |

Stripe pide un monto mínimo por cobro (aprox. $10 MXN).

### Llaves de producción (dinero real)

1. Activa tu cuenta: Dashboard → «Activate account» (datos del negocio y cuenta bancaria donde recibirás los pagos).
2. Cambia el Dashboard a **modo en vivo** (quita «Test mode»). Las llaves en vivo son **distintas**: `pk_live_...` y `sk_live_...` (Developers → API keys).
3. Crea el webhook en vivo: **Developers → Webhooks → Add endpoint** (*Agregar endpoint*).
   - **URL:** `https://TU-DOMINIO/api/pagos/webhook/`
   - **Eventos a escuchar:**
     `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled`, `payment_intent.processing`, `payment_intent.requires_action`, `charge.refunded`, `setup_intent.succeeded`, `payment_method.detached`, `payment_method.automatically_updated`
   - Al crearlo, abre el endpoint y pulsa «Reveal» en **Signing secret** (`whsec_...`) → `STRIPE_WEBHOOK_SECRET`.
4. Pon las tres variables en el `.env` del servidor y aplica con `./scripts/tienda.sh iniciar` (ver `ecommerce_deploy`).

Reglas importantes:
- **Nunca mezcles** llaves de prueba con llaves en vivo, ni el `whsec_` del CLI con el del endpoint en vivo.
- Cada tienda (servidor) puede tener su propia cuenta de Stripe, sus propias llaves y su propio webhook.
- La llave secreta (`sk_...`) y el `whsec_...` no se comparten, no se suben a git y no van al front.
- Si una llave se filtra, revócala o «Roll key» en el Dashboard y actualiza el `.env`.

### Expirar pedidos con tarjeta sin pagar

```bash
python manage.py expire_card_orders --minutes 60
```

Cancela los pedidos con tarjeta pendientes de pago con más de 60 min y libera su inventario. Prográmalo cada 15 min.
En local lo corres a mano; en Docker se programa con cron (ver `ecommerce_deploy/README.md`).

## Roles y permisos

Los roles son Grupos de Django definidos en `apps/users/roles.py`:

| Rol | Puede |
|---|---|
| **Administrador** | Todo el panel: pedidos, catálogo, promociones, configuración, equipo, ver pagos y **reembolsar** |
| **Encargado de catálogo** | Productos, categorías, inventario |
| **Encargado de pedidos** | Ver/gestionar pedidos, ver pagos (no reembolsa), ver catálogo |
| **Transportista** | Reservado para el módulo de reparto (pendiente) |
| **Cliente** | Su cuenta, direcciones, carrito, pedidos, tarjetas |

Para cambiar permisos: edita `ROLE_PERMISSIONS` en `roles.py` y corre `python manage.py create_roles` (es idempotente; el servidor Docker lo corre en cada arranque).

## API

Todo cuelga de `/api/`. Autenticación: `Authorization: Bearer <access>` (JWT). Los precios viajan como texto (`"199.00"`).

**Público**
- `GET /api/tienda/config/` — nombre, tema, módulos, envío y `checkout.card` (`enabled`, `publishableKey`)
- `GET /api/catalogo/categories/`, `GET /api/catalogo/products/` (`?category= ?search= ?min_price= ?max_price= ?featured=1 ?ordering= ?page=`), `GET /api/catalogo/products/suggest/?q=` (texto predictivo: hasta 8 sugerencias, tolera acentos y errores de tecleo; si `?search=` no encuentra coincidencia literal devuelve lo más parecido), `GET /api/catalogo/products/<slug>/`

**Cuenta (`/api/auth/`)**: `login/`, `register/`, `refresh/`, `logout/`, `me/`, `password/change/`, `password-reset/`, `password-reset/confirm/`, `google/`, `addresses/`.

**Cliente**
- Carrito y pedidos: `GET/DELETE pedidos/cart/`, `POST pedidos/cart/items/`, `PATCH/DELETE pedidos/cart/items/<id>/`, `POST pedidos/cart/merge/`, `POST pedidos/checkout/`, `GET pedidos/orders/`, `GET pedidos/orders/<número>/`, `POST pedidos/orders/<número>/cancel/`
- Cupón del carrito: `POST pedidos/cart/coupon/ {code}` (aplica) y `DELETE pedidos/cart/coupon/` (quita). `GET pedidos/cart/` devuelve `discount`, `coupon_code` y `coupon_error`
- Notificaciones: `GET notificaciones/` (`?unread=1`), `GET notificaciones/unread-count/`, `POST notificaciones/<id>/read/`, `POST notificaciones/read-all/`, `DELETE notificaciones/<id>/`
- Tarjetas y pagos: `GET/POST pagos/cards/`, `POST pagos/cards/setup-intent/`, `DELETE pagos/cards/<id>/`, `POST pagos/cards/<id>/default/`, `POST pagos/orders/<número>/pay/`, `POST pagos/orders/<número>/confirm/`, `GET pagos/payments/`

**Landing (`/api/landing/`)**: `GET /` público (secciones visibles, ordenadas, con medios resueltos). Panel (staff): `GET admin/` (esquema + secciones), `PUT admin/sections/<key>/` (`enabled`, `data`), `DELETE admin/sections/<key>/` (restaurar), `PUT admin/order/` (`keys`), `POST admin/assets/` (multipart `file`: imagen ≤5 MB o video MP4/WebM ≤50 MB). El esquema de campos está en `apps/landing/schema.py`.

**Webhook**: `POST /api/pagos/webhook/` (lo llama Stripe; verifica la firma).

**Personal** (según permisos del rol)
- `pedidos/admin/orders/` (+ `status/`, `mark-paid/`), `pedidos/admin/stats/?days=7|30|90`
- `catalogo/admin/inventory/` (`?search= ?level=low|out|ok ?page=`): existencias por variante; devuelve `summary`, `top` (las 10 más bajas) y `results` (todas las demás, de menos a más)
- `auth/admin/customers/` (lista con `?search= ?segment=none|inactive|vip|recurrent|new|abandoned ?ordering=-total_spent|-orders|-last_order|-joined|name`, trae `summary` con conteos) y `auth/admin/customers/<id>/` (resumen de compras, direcciones y pedidos); solo lectura, Administrador y Encargado de pedidos. Segmentos calculados al vuelo (ver `apps/users/customers.py`: inactivo = último pedido hace más de 90 días; VIP = 3+ pedidos y dentro del 10 % que más gasta; recurrente = 2+ pedidos; nuevo = 1 pedido). Los pedidos cancelados no cuentan
- `promociones/admin/promotions/` (CRUD, `?kind= ?is_active= ?search=`) y `.../gift-options/?search=` (productos que se pueden regalar); solo Administrador
- `catalogo/admin/` (`categories/`, `products/`, `variants/`, `images/`, `stock-movements/`)
- `tienda/admin/config/`, `tienda/admin/banners/`
- `auth/admin/team/` (+ `set-password`)
- `notificaciones/admin/campaigns/` (historial y `POST` para enviar un aviso; solo Administrador), `.../audience/` (cuántos lo recibirían) y `.../customers/?search=` (buscar clientes)
- `pagos/admin/payments/` (`?status= ?order= ?search= ?date_from= ?date_to=`) y `POST pagos/admin/payments/<id>/refund/` (solo Administrador)

Reglas de negocio que conviene recordar:
- Estados del pedido: pendiente → confirmado → en preparación → listo → en camino → entregado (recoger en tienda: listo → entregado). Se cancela antes de «en camino».
- Al crear el pedido se copian precios, nombres y dirección y se descuenta el inventario (con bloqueo de filas); cancelar lo reingresa.
- Un pedido con tarjeta **sin pagar no puede avanzar**; solo se puede cancelar. «Marcar como pagado» no aplica a tarjeta.
- Efectivo: se marca pagado al entregar. Transferencia: el personal usa `mark-paid`.
- Alta B2B (opcional): con `ConfiguracionTienda.require_customer_approval` el registro (`POST auth/register/`, multipart) pide razón social, RFC, tipo de negocio, dirección de entrega y 5 documentos (constancia fiscal, comprobante de domicilio, identificación, aviso de apertura, aviso de funcionamiento o licencia sanitaria; PDF/JPG/PNG ≤ 5 MB, validados por contenido). La cuenta nace `pending`; se envían un correo al cliente y otro al correo de ventas. El Administrador revisa en `auth/admin/applications/` (lista, detalle, `approve/`, `reject/` con motivo, y descarga de documentos). Al aprobar, el correo trae un enlace (`/verificar-correo?token=`, `POST auth/verify-email/`) que confirma el correo; comprar (carrito, cupón, checkout) exige aprobado + correo confirmado (403 si no). Un rechazado reenvía con `POST auth/me/application/`. Los documentos se guardan en `PRIVATE_ROOT` (volumen `private`), nunca en `/media`.
- Imágenes de la página de inicio: al subirlas se convierten a WebP (≤1600 px, ≲220 KB) con una versión de 640 px (`image_srcset` en la API pública). Las ya subidas se convierten con `manage.py optimize_assets`. `/media/` se sirve con `Cache-Control: public, max-age=31536000, immutable` (cada subida tiene nombre nuevo). La imagen para compartir (`seo_image`) se recorta a 1200×630.
- SEO: títulos/descripciones de inicio y catálogo, complemento de categorías, horario y zona de servicio se editan en Configuración → «Google y redes» (`seo` en `tienda/config/`).
- Textos legales: `GET tienda/legal/<aviso-de-privacidad|terminos-y-condiciones>/` (público) y `tienda/admin/legal/` (Administrador edita). Nacen como plantilla con «[Pegar aquí el texto del cliente]».
- Crédito: el Administrador fija `credit_days` (0/15/30/60) en el cliente (`PATCH auth/admin/customers/<id>/`); el cliente solo puede usar ese plazo exacto (`credit_options` en `auth/me/`). El pedido nace con `credit_days` y `credit_due_date`, queda pendiente y aparece en `pedidos/admin/credits/` (lista aparte). Al `mark-paid` (con `settled_via`) pasa a `pagos/admin/registro/` con método `credit`.
- Avisos y correos: cada evento del pedido (creado, pagado, cambio de estado, reembolso) crea un aviso en la campana del cliente y, si es importante, le manda un correo. Con tarjeta, el correo de confirmación sale cuando se recibe el pago. Un fallo del correo nunca afecta al pedido (queda en el log).
- Descuentos: hay tres tipos (cupón con código, descuento automático para todos y regalo por compra). **Excepción: los descuentos automáticos en porcentaje sin tope ni mínimo son «de precio»**: siempre se aplican por variante (el mayor % que cubra cada una), igual que el precio tachado de la tienda, y el pedido guarda su parte en `price_discount_amount/name`. Sobre lo que queda (ya con ese descuento) **no se acumulan** cupón, monto fijo, con tope/mínimo y regalo: se aplica solo el que más beneficia al cliente (un regalo se compara por el precio del producto regalado; en empate gana el cupón). El pedido guarda una copia del descuento (`discount_amount`, `discount_name`, `discount_code`) y el regalo entra como artículo en $0 que descuenta inventario. Cada promoción puede limitarse a ciertas **categorías (incluye subcategorías), productos o variantes concretas (talla, color…)**; vacío = toda la tienda. Con alcance, el descuento se calcula solo sobre los productos elegibles y el regalo solo cuenta las piezas elegibles (una playera no suma para el regalo de pantalones). Los productos públicos (`/catalogo/products/`) traen `promotions` Además traen `promo_min_price`/`promo_max_price` y, por variante, `promo_price` cuando hay un descuento automático en porcentaje sin tope ni compra mínima (los de monto fijo, con tope o con mínimo solo salen como etiqueta porque dependen del carrito). (máx. 2 etiquetas, regalos primero; los cupones no se muestran porque su código es privado). Los usos se cuentan sobre pedidos **no cancelados**, así que cancelar libera el cupón y reingresa el regalo. El módulo se enciende con «Promociones y cupones» en Configuración → Módulos; apagado, no se aplica nada.
- Inventario: `ConfiguracionTienda.low_stock_threshold` (por defecto 5). Cuando una variante **cruza** ese umbral hacia abajo, o llega a 0, se crea un aviso (campana) solo para el personal (Administrador, Encargado de catálogo y Encargado de pedidos). No se repite en cada venta; vuelve a avisar si se reabastece por encima del umbral y se vuelve a bajar.
- Promociones (avisos): los avisos marcados como «promoción» solo llegan a quienes aceptaron promociones (casilla al registrarse o en su perfil, **sin marcar por defecto**). Los avisos no promocionales llegan a todos los clientes activos.

## Comandos útiles

| Comando | Para qué |
|---|---|
| `python manage.py create_roles` | Crea/actualiza roles y permisos |
| `python manage.py setup_store --admin-email x@y.com --reset-password` | Crea el administrador y la config inicial (lo usa `instalar` en Docker; lee `ADMIN_PASSWORD` del entorno) |
| `python manage.py apply_brand jhon_grand --landing` | Siembra el contenido de la landing (secciones aún no editadas); `--reset-landing` sobrescribe todo |
| `python manage.py apply_brand jhon_grand --lock` | Aplica una marca fija (colores, tipografías, logos, favicon, encabezado). Con `--lock` el dueño ya no edita la identidad visual desde el panel; `--unlock` la libera. `setup_store --brand jhon_grand --lock-brand` lo hace en la instalación |
| `python manage.py expire_card_orders --minutes 60` | Cancela pedidos con tarjeta sin pagar |
| `python manage.py send_abandoned_carts [--dry-run]` | Envía el recordatorio de carrito abandonado (módulo en Configuración; solo a quien aceptó promociones, una vez por abandono, carritos de hasta 14 días). Programar con cron cada 30 min |
| `python manage.py prune_notifications` | Borra avisos leídos de más de 90 días y no leídos de más de un año (`--read-days`, `--unread-days`) |
| `python manage.py createsuperuser` | Super-usuario para `/admin/` |

## Pruebas

El repositorio trae `.github/workflows/ci.yml`: en cada push corre `check`, verifica que no falten migraciones (`makemigrations --check`) y ejecuta todas las pruebas.

```bash
python manage.py test                       # todo
python manage.py test apps.pagos            # solo pagos
```

Las pruebas de pagos usan un Stripe falso en memoria: no necesitan red ni llaves. Para probarlas sobre MariaDB (como producción) usa `./scripts/tienda.sh probar` en `ecommerce_deploy`.

## Notas de base de datos

- **Migraciones**: se generan con `makemigrations` y se suben a git. Si cambias modelos, genera y aplica de nuevo.
- **MariaDB** no soporta índices únicos condicionales ni CHECK sobre columnas auto-incrementales; el código ya lo contempla (p. ej. «una sola dirección principal» se garantiza en el código).
- Cambiar de SQLite a MariaDB en un proyecto ya empezado: borra `db.sqlite3` y las migraciones locales, regenéralas y vuelve a migrar (en desarrollo no hay datos que conservar).

## Producción

No se despliega a mano: usa `ecommerce_deploy` (Docker + Caddy + MariaDB). Ahí `instalar` genera el `.env` con claves aleatorias, y las llaves de Stripe se agregan después editando ese `.env`.
Detalles de seguridad pendientes antes de abrir al público: mover el JWT a cookies `httpOnly` y usar un caché compartido (Redis) para los límites de intentos si hay varios procesos.


## Marcas (white-label por cliente)

Cada cliente tiene una marca fija en `apps/tienda/brands.py` (`PRESETS`) con sus logos en `apps/tienda/brands/<marca>/` (`logo.png` positivo, `logo_dark.png` horizontal para fondo oscuro, `favicon.png`). Con el candado (`brand_locked`) el API ignora cambios a colores, tipografías, modo, estilo de encabezado y redondez; nombre, textos, contacto, banners y demás contenido siguen editables. Para otro cliente: agregar un preset y su carpeta de imágenes.
