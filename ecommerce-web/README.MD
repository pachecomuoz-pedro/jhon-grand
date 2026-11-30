# Frontend (Next.js + TypeScript + MUI)

La tienda y el panel de administración en una sola app. Consume la API del backend (`ecommerce_back`).
Arquitectura y reglas de carpetas: [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Contenido

- [Qué incluye](#qué-incluye)
- [Arranque local (desarrollo)](#arranque-local-desarrollo)
- [Variables de entorno](#variables-de-entorno)
- [Pagos con tarjeta (Stripe)](#pagos-con-tarjeta-stripe)
- [Rutas](#rutas)
- [Comandos](#comandos)
- [Producción](#producción)

## Qué incluye

- **Tienda** (`/`): catálogo, producto, carrito (invitado en el navegador, se une al iniciar sesión), checkout, cuenta (pedidos, direcciones, tarjetas, perfil).
- **Panel** (`/admin`): inicio con ventas, pedidos, productos y categorías (imágenes e inventario), pagos con tarjeta y reembolsos, equipo y roles, configuración de la tienda con vista previa.
- El **aspecto** (colores, tipografía, logo, banners, módulos) sale de la configuración que el dueño edita en el panel: no se cambia código para personalizar una tienda.

Stack: Next.js 15 (App Router), React 19, TypeScript, Material UI 7, Stripe.js (`@stripe/stripe-js`, `@stripe/react-stripe-js`).

## Arranque local (desarrollo)

Requisitos: Node 22 y el backend corriendo (ver `ecommerce_back/README.md`).

```bash
cd ecommerce_front
npm install
cp .env.example .env.local        # Windows: copy .env.example .env.local
npm run dev                       # http://localhost:3000
```

Orden recomendado: 1) backend en `http://localhost:8000`, 2) front en `http://localhost:3000`.
El backend debe permitir ese origen (`CORS_ALLOWED_ORIGINS=http://localhost:3000`, que ya es el valor por defecto).

Para entrar al panel: crea un usuario con `createsuperuser` en el backend, asígnale el grupo **Administrador** en `http://localhost:8000/admin/` y entra por `http://localhost:3000/ingresar` → `/admin`.

## Variables de entorno

En desarrollo se usa `.env.local` (Next lo lee solo; no se sube a git).

| Variable | Valor en desarrollo | Para qué sirve |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | URL del backend **visible para el navegador** (se incrusta al compilar) |
| `API_URL` | `http://localhost:8000` | URL del backend para el **servidor de Next** (en Docker es `http://backend:8000`) |
| `PUBLIC_URL` | *(vacío en local)* | Solo producción: dominio público de la tienda; Docker lo pone solo |

**Las llaves de Stripe NO van en el front.** La llave publicable se la entrega el backend en `GET /api/tienda/config/` → `checkout.card.publishableKey`, y solo si el backend tiene Stripe configurado. Así cada tienda usa sus propias llaves sin recompilar el front. Si cambias las llaves en el `.env` del backend, el front las toma solo (la config se cachea hasta 60 s).

En Docker, `NEXT_PUBLIC_API_URL=same-origin`: el navegador llama al mismo dominio de la tienda y el proxy (Caddy) manda `/api/*` al backend. Por eso la imagen no depende de ningún dominio.

## Pagos con tarjeta (Stripe)

Qué ve el cliente:
- **Checkout**: aparece «Tarjeta de crédito o débito» solo si el backend tiene Stripe activo. Al continuar se crea el pedido y se pasa a `/checkout/pago/<número>`.
- **Pantalla de pago**: elige una tarjeta guardada o escribe una nueva (opción «Guardar para próximas compras»). Maneja la verificación 3D Secure del banco.
- **Mi cuenta → Tarjetas** (`/cuenta/tarjetas`): agregar (sin cobrar), hacer principal y eliminar.
- **Mis pedidos**: un pedido con tarjeta sin pagar muestra «Pagar ahora».

Qué ve el personal:
- **Pagos** (`/admin/pagos`): historial de todos los cobros con filtros; detalle con rechazo, recibo y reembolsos. Solo el **Administrador** reembolsa.
- En el detalle del pedido: intentos de pago; un pedido con tarjeta sin pagar solo se puede cancelar.

Los datos de la tarjeta se escriben en un campo de Stripe (iframe): **nunca pasan por esta app ni por tu servidor**.

Para probar necesitas las llaves de prueba en el `.env` del backend: la guía paso a paso está en `ecommerce_back/README.md` → «Pagos con Stripe». Tarjeta de prueba: `4242 4242 4242 4242`, cualquier fecha futura y CVC.

## Rutas

| Zona | Rutas |
|---|---|
| Tienda | `/`, `/productos`, `/categoria/[slug]`, `/producto/[slug]`, `/buscar`, `/carrito`, `/checkout`, `/checkout/pago/[número]`, `/checkout/exito/[número]` |
| Cuenta | `/cuenta` (perfil), `/cuenta/pedidos`, `/cuenta/pedidos/[número]`, `/cuenta/direcciones`, `/cuenta/tarjetas` |
| Acceso | `/ingresar`, `/registro`, `/recuperar`, `/restablecer-contrasena` |
| SEO | `/sitemap.xml` (inicio, categorías y productos) y `/robots.txt` (bloquea panel, cuenta, carrito, checkout y búsqueda) se generan solos con `PUBLIC_URL` |
| Panel | `/admin`, `/admin/pedidos`, `/admin/pagos`, `/admin/catalogo/productos`, `/admin/catalogo/categorias`, `/admin/equipo`, `/admin/configuracion` |

El menú del panel se adapta al rol (el servidor revisa los permisos reales en cada llamada).

## Comandos

| Comando | Para qué |
|---|---|
| `npm run dev` | Desarrollo con recarga |
| `npm run typecheck` | Revisa los tipos de TypeScript (córrelo antes de construir) |
| `npm run check:arch` | Verifica las reglas de carpetas de `ARCHITECTURE.md` |
| `npm run build` / `npm start` | Compilación y servidor de producción |

## Integración continua

`.github/workflows/ci.yml` corre en cada push: tipos, reglas de arquitectura y compilación.

## Producción

No se despliega a mano: `ecommerce_deploy` construye la imagen (`Dockerfile`, salida `standalone`) y la corre junto al backend, MariaDB y Caddy.
Pendiente de seguridad antes de abrir al público: mover el JWT de `localStorage` a cookies `httpOnly`.
