# Despliegue de la tienda (Docker)

**Un servidor = una tienda.** Todo corre junto en 4 contenedores y se controla con un solo script:

```
Internet ─► Caddy (80/443, HTTPS automático)
              ├─ /api, /media, /static, /django-admin ─► backend (Django) ─► MariaDB
              └─ todo lo demás ─────────────────────────► frontend (Next.js)
```

## Contenido

- [Carpetas y requisitos](#carpetas-y-requisitos)
- [Probar en tu computadora](#probar-en-tu-computadora)
- [Instalar en un servidor real](#instalar-en-un-servidor-real)
- [Jhon Grand: instalación paso a paso](#jhon-grand-instalación-paso-a-paso)
- [El archivo `.env`](#el-archivo-env)
- [Activar pagos con Stripe](#activar-pagos-con-stripe)
- [Tareas programadas (cron)](#tareas-programadas-cron)
- [Día a día](#día-a-día)
- [Actualizar el código (paso a paso)](#actualizar-el-código-paso-a-paso)
- [Respaldos](#respaldos)
- [Dónde vive cada cosa](#dónde-vive-cada-cosa)
- [Problemas comunes](#problemas-comunes)

## Carpetas y requisitos

```
proyecto/
  ecommerce_back/    (con Dockerfile)
  ecommerce_front/   (con Dockerfile)
  ecommerce_deploy/  (esta carpeta)
```

Requisitos: Docker con Compose v2 y `openssl`. En Windows usa la terminal de **Ubuntu (WSL)** y mantén el proyecto dentro de WSL.

Para construir las imágenes y correr `probar` **no hace falta ningún `.env`**.

## Probar en tu computadora

Sirve para ver todo el sistema junto (como en producción) sin dominio ni HTTPS.
Si solo quieres programar, es más cómodo el modo desarrollo de `ecommerce_back` y `ecommerce_front` (ver sus README).

```bash
cd ecommerce_deploy
chmod +x scripts/tienda.sh
./scripts/tienda.sh construir      # construye las imágenes (5-15 min la primera vez)
./scripts/tienda.sh probar         # (recomendado) pruebas del backend sobre MariaDB
./scripts/tienda.sh instalar demo.localhost "Tienda Demo" tu@correo.com --local
# abre http://demo.localhost
```

- Con `--local` el dominio debe terminar en **`.localhost`** (así tu navegador lo resuelve solo).
- `instalar` muestra **una sola vez** la contraseña del administrador. Guárdala; si la pierdes: `./scripts/tienda.sh admin tu@correo.com` genera una nueva.
- Para empezar de cero: `./scripts/tienda.sh desinstalar`.
- **Sin dominio (pruebas por IP)**: `./scripts/tienda.sh instalar 203.0.113.10 "Mi Tienda" tu@correo.com --ip` deja la tienda en `http://<IP>` por HTTP, sin certificado (cookies sin `Secure`). Solo para pruebas.

## Instalar en un servidor real

1. Compra el dominio y crea un registro DNS tipo **A** que apunte a la IP del servidor.
2. Abre los puertos **80 y 443** en el firewall del servidor.
3. Copia las tres carpetas al servidor, dale permisos al script (ver [Permission denied](#problemas-comunes)) y ejecuta:
   ```bash
   chmod +x scripts/tienda.sh
   ./scripts/tienda.sh construir
   ./scripts/tienda.sh instalar midominio.com "Mi Tienda" dueno@correo.com
   ```
4. Caddy pide y renueva el certificado HTTPS solo (Let's Encrypt, gratis). No se compra ni se instala nada a mano. El correo del administrador se usa como contacto del certificado.

`instalar` crea el `.env` (con claves aleatorias), levanta todo, aplica migraciones, crea los roles y el administrador.

## El archivo `.env`

Lo genera `instalar` en `ecommerce_deploy/.env`. **No lo copies a mano** (hay un `.env.example` solo como documentación) y no lo subas a git. Después de editarlo, aplica los cambios con:

```bash
./scripts/tienda.sh iniciar
```

### Generadas por `instalar` (no las toques)

| Variable | Qué es |
|---|---|
| `DOMAIN`, `PUBLIC_URL` | Dominio de la tienda y su URL pública (`https://...`; en `--local`, `http://...`) |
| `COOKIE_SECURE` | `True` con HTTPS; `False` en `--local` |
| `SECRET_KEY` | Clave de Django (aleatoria). **Si la cambias se cierran todas las sesiones** |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_ROOT_PASSWORD` | Base de datos MariaDB. MariaDB guarda estas contraseñas en su volumen: cambiarlas en el `.env` después **no** las cambia en la base |
| `ADMIN_EMAIL` | Correo del administrador inicial |
| `BACK_DIR`, `FRONT_DIR`, `BACK_IMAGE`, `FRONT_IMAGE` | De dónde se construyen las imágenes y cómo se llaman |

### Opcionales (descomenta y llena)

| Variable | Para qué | Cómo obtenerla |
|---|---|---|
| `DEFAULT_FROM_EMAIL` | Remitente de los correos | Un correo de tu dominio, p. ej. `no-reply@midominio.com` |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS` | Correo SMTP real (sin esto los correos solo se imprimen en `logs backend`) | Los da tu proveedor de correo (Brevo, Amazon SES, Gmail con contraseña de aplicación, etc.) |
| `ACCOUNT_EMAIL_VERIFICATION` | `optional` (default) o `mandatory` (exige verificar el correo; requiere SMTP funcionando) | — |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Login con Google | Google Cloud Console → APIs y servicios → Credenciales (URI de redirección: `https://TU-DOMINIO/accounts/google/login/callback/`) |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | Pagos con tarjeta | Ver la sección siguiente |
| `WEB_CONCURRENCY` | Procesos del backend (default 3) | Súbelo si el servidor tiene más CPU |

## Activar pagos con Stripe

Sin las llaves, la opción «Tarjeta» no aparece en la tienda (todo lo demás funciona igual). Cada tienda puede tener su propia cuenta de Stripe.

### Paso 1 — Llaves (publicable y secreta)

1. Entra a <https://dashboard.stripe.com> (crea la cuenta si no tienes: <https://dashboard.stripe.com/register>).
2. **Para probar:** deja activado el **modo de prueba** («Test mode») y ve a **Developers → API keys** (*Desarrolladores → Claves de API*).
   **Para cobrar de verdad:** primero **activa la cuenta** (datos del negocio y cuenta bancaria), quita el modo de prueba y ve a la misma sección. Las llaves en vivo son otras.
3. Copia:

   | Dónde en Stripe | Empieza con | Va en |
   |---|---|---|
   | Publishable key | `pk_test_` / `pk_live_` | `STRIPE_PUBLISHABLE_KEY` |
   | Secret key (pulsa «Reveal») | `sk_test_` / `sk_live_` | `STRIPE_SECRET_KEY` |

4. En **Settings → Payment methods** verifica que **Cards** esté activado.

### Paso 2 — Webhook (secreto `whsec_`)

El webhook es cómo Stripe avisa a tu tienda que un pago se completó o se reembolsó. Necesita una URL pública con HTTPS, así que se crea **cuando ya tienes dominio**:

1. Stripe Dashboard → **Developers → Webhooks → Add endpoint** (*Agregar endpoint*). Estando en el mismo modo (prueba o en vivo) que tus llaves.
2. **URL:** `https://TU-DOMINIO/api/pagos/webhook/`
3. **Eventos:**
   ```
   payment_intent.succeeded
   payment_intent.payment_failed
   payment_intent.canceled
   payment_intent.processing
   payment_intent.requires_action
   charge.refunded
   setup_intent.succeeded
   payment_method.detached
   payment_method.automatically_updated
   ```
4. Crea el endpoint, ábrelo y en **Signing secret** pulsa «Reveal»: es el `whsec_...` → `STRIPE_WEBHOOK_SECRET`.

### Paso 3 — Ponerlo en el `.env`

```bash
nano .env      # descomenta y llena las tres líneas
```
```dotenv
STRIPE_SECRET_KEY=sk_live_xxxxxxxxxxxxxxxx
STRIPE_PUBLISHABLE_KEY=pk_live_xxxxxxxxxxxxxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxxxxxx
```
```bash
./scripts/tienda.sh iniciar        # aplica los cambios
```

Compruébalo: abre la tienda, agrega un producto y en el checkout debe aparecer «Tarjeta de crédito o débito». En Stripe → Webhooks → tu endpoint, los envíos deben mostrar respuestas **200**.

### Probar Stripe en un servidor sin dominio o en `--local`

Stripe no puede llamar a `demo.localhost`. Dos opciones:
- **Sin webhook:** pon solo `STRIPE_SECRET_KEY` y `STRIPE_PUBLISHABLE_KEY` de prueba. El pago funciona igual (el front confirma el resultado con el servidor); solo faltaría la red de seguridad del webhook.
- **Con webhook en local:** instala el [Stripe CLI](https://docs.stripe.com/stripe-cli), haz `stripe login` y ejecuta `stripe listen --forward-to http://demo.localhost/api/pagos/webhook/`. Te imprime un `whsec_...` temporal para `STRIPE_WEBHOOK_SECRET`.
  (Si el CLI no resuelve `demo.localhost`, usa el backend en modo desarrollo: ver `ecommerce_back/README.md`.)

Tarjetas de prueba (modo de prueba): `4242 4242 4242 4242` aprueba; `4000 0027 6000 3184` pide 3D Secure; `4000 0000 0000 9995` rechaza. Cualquier fecha futura y CVC.

### Reglas de oro

- **Prueba y producción no se mezclan:** llaves `_test_` con `whsec_` de modo de prueba; llaves `_live_` con el `whsec_` del endpoint en vivo.
- Nunca compartas `sk_...` ni `whsec_...` ni los subas a git. Los respaldos incluyen el `.env`: guárdalos en un lugar privado.
- Si una llave se filtra: «Roll key» en Stripe, actualiza el `.env` y ejecuta `iniciar`.

## Tareas programadas (cron)

Los pedidos con tarjeta que nadie paga se cancelan a los 60 minutos (y se libera su inventario) con un comando que debes programar **una vez por servidor**:

```bash
crontab -e
```
```cron
*/15 * * * * cd /ruta/a/ecommerce_deploy && ./scripts/tienda.sh manage expire_card_orders --minutes 60 >> /var/log/expirar_pedidos.log 2>&1
```

(Cambia `/ruta/a/` por la ruta real. Si no usas Stripe, no hace falta.) Prueba a mano: `./scripts/tienda.sh manage expire_card_orders`.

Una vez al día conviene limpiar los avisos viejos de la campana (leídos de más de 90 días y no leídos de más de un año):

```cron
30 3 * * * cd /ruta/a/ecommerce_deploy && ./scripts/tienda.sh manage prune_notifications >> /var/log/limpiar_avisos.log 2>&1
```

Si activas **«Recordatorio de carrito abandonado»** (Configuración → Módulos), programa también el envío. Corre cada 30 minutos; solo escribe a quien dejó el carrito quieto las horas que configuraste, aceptó promociones y no ha recibido ya el aviso de ese abandono:

```cron
*/30 * * * * cd /ruta/a/ecommerce_deploy && ./scripts/tienda.sh manage send_abandoned_carts >> /var/log/carritos_abandonados.log 2>&1
```

Prueba sin enviar nada: `./scripts/tienda.sh manage send_abandoned_carts --dry-run`.

## Día a día

| Quiero… | Comando |
|---|---|
| Ver qué corre | `estado` |
| Apagar / encender todo | `detener` / `iniciar` |
| Publicar código nuevo | `construir` y luego `actualizar` |
| Respaldo | `respaldo` → `backups/<fecha>/` |
| Restaurar | `restaurar backups/<fecha>` |
| Ver registros | `logs backend` (o `frontend`, `db`, `caddy`) |
| Nuevo administrador / cambiar contraseña | `admin correo@x.com` |
| Comando de Django | `manage <comando>` (p. ej. `manage createsuperuser`) |
| Ejecutar un archivo SQL (carga de productos) | `sql archivo.sql` (respalda primero) |
| Aplicar cambios del `.env` (correo, Google, Stripe) | edita `.env` y `iniciar` |
| Pruebas del backend sobre MariaDB | `probar` |
| Aplicar / bloquear la marca del cliente | `manage apply_brand jhon_grand --lock` (`--unlock` la libera) |
| Borrar la tienda | `desinstalar` (hace respaldo antes) |
| Ver todos los comandos | `ayuda` |

Todos se ejecutan como `./scripts/tienda.sh <comando>`; `ayuda` los lista.
`actualizar` siempre respalda primero. Las migraciones y `create_roles` se aplican solas al arrancar el backend.

## Actualizar el código (paso a paso)

Sirve igual para tu computadora (`--local`) y para un servidor. Docker **no ve** tus cambios hasta que reconstruyes las imágenes, por eso son dos pasos: `construir` (crea la imagen nueva) y `actualizar` (la pone a funcionar).

### 1. Antes de construir (en tu entorno de desarrollo)

- Si cambiaste o agregaste **modelos** en el backend, genera las migraciones ahí y deja los archivos en `ecommerce_back/apps/*/migrations/`:
  ```bash
  cd ecommerce_back && source .venv/bin/activate
  python manage.py makemigrations users tienda catalogo pedidos pagos
  ```
  El servidor **no** crea migraciones: solo aplica las que vienen con el código. Si faltan, la columna nueva no existe y la tienda falla.
- Si agregaste librerías: en el back van en `requirements.txt` y en el front en `package.json`. Docker las instala solo al construir (no hace falta correr `npm install` aquí).
- (Recomendado) Revisa los tipos del front: `cd ecommerce_front && npm run typecheck`.

### 2. Construir y actualizar

```bash
cd ecommerce_deploy
./scripts/tienda.sh construir       # imágenes nuevas del back y del front
./scripts/tienda.sh probar          # (recomendado) pruebas del backend sobre MariaDB
./scripts/tienda.sh actualizar      # respalda, reinicia con las imágenes nuevas
./scripts/tienda.sh iniciar         # por si modificaste el .env con nuevas claves
./scripts/tienda.sh sql archivo.sql # para actualizar la base de datos con sentencias sql directamente
```

`actualizar` primero hace un respaldo y, si falla, no continúa. Al arrancar, el backend aplica solo las migraciones (`migrate`) y sincroniza los roles (`create_roles`). No ejecutes nada más a mano.

### 3. Comprobar

```bash
./scripts/tienda.sh estado          # los 4 servicios deben estar "healthy" / "running"
./scripts/tienda.sh logs backend    # sin errores al arrancar; Ctrl+C para salir
```

Abre la tienda en el navegador y haz una compra de prueba. Si algo no se ve actualizado, recarga sin caché (Ctrl+Shift+R): el navegador guarda archivos del front.

### Qué paso necesito según lo que cambié

| Cambié… | Hago |
|---|---|
| Código del backend o del front | `construir` → `actualizar` |
| Solo el `.env` (llaves de Stripe, correo, Google) | `iniciar` (no hace falta construir) |
| Modelos del backend | `makemigrations` en desarrollo → `construir` → `actualizar` |
| Solo configuración de la tienda (colores, banners, productos) | Nada: se hace desde el panel `/admin` |
| Quiero volver atrás | `restaurar backups/<fecha>` y reconstruye el código anterior |

### Si trabajas con dos servidores (desarrollo y producción)

Haz el flujo anterior primero en tu computadora (`--local`), pruébalo, y luego copia el mismo código al servidor y repite `construir` → `actualizar` allí. Así nunca estrenas código directo en producción.

## Respaldos

`respaldo` guarda en `backups/<fecha>/`: la base de datos, los archivos subidos (fotos) y una copia del `.env` (`env.backup`, con secretos).
**Copia esa carpeta fuera del servidor** (otro equipo o almacenamiento en la nube): un respaldo en el mismo disco no sirve si el disco falla.

## Dónde vive cada cosa

- `.env` — secretos y configuración (no se sube a git).
- `Caddyfile` — reglas del proxy (lo genera `instalar`).
- Volúmenes Docker: `tienda_db_data` (base de datos), `tienda_media` (fotos subidas), `tienda_private` (documentos fiscales y sanitarios de los clientes: no se sirven públicamente; entran en `respaldo`), `tienda_caddy_data` (certificados HTTPS).
- `backups/` — respaldos.
- El admin de Django está en `/django-admin/` (solo para ti como dueño de la plataforma); el panel de la tienda es `/admin`.
- Los archivos subidos se sirven desde Django (suficiente para empezar). Con mucho tráfico se migra a S3/R2.

## Problemas comunes

| Síntoma | Causa y solución |
|---|---|
| `Permission denied` al ejecutar `./scripts/tienda.sh` | El script perdió el permiso de ejecución (pasa al descomprimir un zip o copiar desde Windows): `chmod +x scripts/tienda.sh` |
| `bad interpreter: /usr/bin/env bash^M` o `$'\r': command not found` | El script tiene finales de línea de Windows (CRLF): `sed -i 's/\r$//' scripts/tienda.sh` |
| Error 500 al subir imágenes (`Permission denied: '/app/media/...'` en `logs backend`) | La carpeta `media` quedó con dueño `root` (p. ej. se creó a mano como root). El backend corre como usuario `app`: `docker compose -p tienda exec -u root backend chown -R app:app /app/media` |
| `Access denied for user 'tienda'` al instalar | Quedó un volumen de un intento anterior con otras contraseñas: `docker compose -p tienda down -v` y vuelve a `instalar` |
| `demo.localhost` no abre | Con `--local` el dominio debe terminar en `.localhost` (no `demolocalhost`) |
| La tienda funciona pero «Tarjeta» no aparece | Faltan `STRIPE_SECRET_KEY` o `STRIPE_PUBLISHABLE_KEY` en `.env`, o no ejecutaste `iniciar`; la config se cachea hasta 60 s |
| Error al pagar con tarjeta | Revisa `logs backend`. Verifica que las llaves sean del mismo modo (prueba/en vivo) y que Cards esté activado en Stripe |
| El pago se hace pero el pedido sigue «pendiente de pago» | El webhook no llega o tiene el `whsec_` equivocado: en Stripe → Webhooks revisa los envíos y compara el secreto |
| Los pedidos con tarjeta no se cancelan solos | Falta programar el cron de `expire_card_orders` |
| No llegan los recordatorios de carrito abandonado | Falta el cron de `send_abandoned_carts`, el módulo está apagado, el cliente no aceptó promociones, o no ha pasado el tiempo de espera (`--dry-run` te dice cuántos hay por enviar) |
| Los clientes no reciben correos de sus pedidos | Falta llenar `EMAIL_HOST` y las demás variables de correo en el `.env`; sin eso los correos solo se imprimen en los registros. Los avisos de la campana funcionan igual |
| El certificado HTTPS no se emite | El DNS aún no apunta al servidor, o los puertos 80/443 están cerrados: `logs caddy` |


## Jhon Grand: instalación paso a paso

Ruta en el servidor: `/home/jhon-grand/`, con las tres carpetas hermanas (`ecommerce_back`, `ecommerce_front`, `ecommerce-deploy`).

> Si `BACK_DIR`/`FRONT_DIR` no coinciden con los nombres de tus carpetas, `construir` avisa «No encuentro …/Dockerfile». Renombra las carpetas a `ecommerce_back` y `ecommerce_front`, o pon las rutas en el `.env`.

### 1. Preparar el script (una sola vez)

```bash
cd /home/jhon-grand/ecommerce-deploy
chmod +x scripts/tienda.sh              # arregla «Permission denied»
sed -i 's/\r$//' scripts/tienda.sh      # limpia finales de línea de Windows (CRLF)
```

Si la carpeta viene de un zip o de Windows, haz lo mismo por si acaso. El `sed` no daña el archivo si ya está limpio.

### 2. Construir e instalar

```bash
./scripts/tienda.sh construir
./scripts/tienda.sh instalar midominio.com "Jhon Grand" correo@admin.com
```

Guarda la contraseña de administrador que imprime (se muestra una sola vez).

### 3. Aplicar la marca (con candado)

```bash
./scripts/tienda.sh manage apply_brand jhon_grand --lock
```

Pone logos, favicon, colores (índigo y dorado), tipografías (Cinzel y Montserrat) y encabezado oscuro. Con `--lock` el dueño ya no puede cambiar la identidad visual desde Configuración; textos, contacto, banners y productos siguen editables. No hace falta reconstruir. Para liberar la marca: `manage apply_brand jhon_grand --unlock`.

### Página de inicio (landing) y tienda en `/tienda`

La raíz del sitio (`/`) es ahora la página de inicio y la tienda vive en `/tienda`. Para cargar los textos de Jhon Grand (solo las secciones que aún no se han editado):

```bash
./scripts/tienda.sh manage apply_brand jhon_grand --lock --landing
```

`--reset-landing` sobrescribe también lo ya editado. El contenido se edita en el panel: **Página de inicio** (textos, imágenes, videos, mostrar/ocultar y orden de secciones). Límites: imágenes 5 MB (JPG/PNG/WebP/GIF) y videos 50 MB (MP4/WebM) o enlace de YouTube/Vimeo. Caddy acepta hasta 60 MB solo en la subida de la landing; si ya tienes instalada la tienda, actualiza el `Caddyfile` (ver `Caddyfile` del repo) y reinicia con `./scripts/tienda.sh actualizar`.

### 4. Completar desde el panel (`/admin`)

Teléfono, WhatsApp, correo, dirección y redes (Configuración), banners, categorías y productos con sus fotos.

### 5. Correo, pagos y tareas programadas

Llena en el `.env` las variables de correo y, si aplica, Stripe, y ejecuta `./scripts/tienda.sh iniciar`. Programa los cron de [Tareas programadas](#tareas-programadas-cron).

### Actualizar después

```bash
cd /home/jhon-grand/ecommerce-deploy
./scripts/tienda.sh construir
./scripts/tienda.sh actualizar
```


## Dominio con `www`, encabezados de seguridad y Analytics

- **www (JG-07):** `instalar` ya genera `www.<dominio>` con redirección 301 al dominio sin www. Crea en el DNS (Hostinger) un registro `www` (CNAME a `<dominio>` o A a la misma IP del servidor); Caddy saca el certificado solo. Prueba: `curl -sI https://www.<dominio>/tienda` → `301` a `https://<dominio>/tienda`.
- **Encabezados (JG-08):** HSTS (`max-age=86400`), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` y CSP en modo **solo reportar** (no bloquea nada; revisa la consola del navegador y, sin avisos, cambia a `Content-Security-Policy`). Se ocultan `Server`, `Via` y `X-Powered-By`. Sube HSTS por etapas (86400 → 604800 → 31536000).
- **Tienda ya instalada:** copia el `scripts/tienda.sh` nuevo y ejecuta `./scripts/tienda.sh caddy` (respalda el Caddyfile anterior en `backups/`, lo regenera y reinicia Caddy). Para el front con `X-Powered-By` desactivado, reconstruye: `./scripts/tienda.sh construir && ./scripts/tienda.sh actualizar`.
- **Analytics (JG-14):** en el panel, Configuración → Google y redes: pega el ID `G-XXXXXXXXXX` de GA4 y el código de Search Console. Vacío = no se mide nada. Eventos: `alta_enviada`, `click_telefono`, `click_whatsapp`, `purchase`; sin datos personales, IP anonimizada, sin señales de publicidad.
