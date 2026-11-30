# Arquitectura del front

Next.js (App Router) + TypeScript + Material UI. Una sola app con dos zonas:

- **Tienda** (vista principal, pública, SEO): `/`, `/categoria/[slug]`, `/producto/[slug]`, `/carrito`, `/checkout`, `/cuenta/*`
- **Administración** (personal con rol): `/admin/*` (catálogo, pedidos, configuración de la tienda)

## Carpetas

```
src/
  app/            SOLO rutas y layouts; delgadas. Aquí no hay lógica.
    (tienda)/     grupo de rutas de la tienda (header, footer, carrito)
    admin/        panel (layout propio con menú lateral y guardia de rol)
  features/       una carpeta por tema de negocio, autocontenida
    auth/  cart/  catalog/  store-shell/ (header, footer)  orders/  account/  notifications/  store-settings/ ...
      api.ts        llamadas al backend de ese tema
      types.ts      tipos de las respuestas
      hooks.ts      lectura/escritura de datos
      components/   piezas de UI de ese tema
  shared/         lo reutilizable, sin lógica de negocio
    config/       tipo StoreConfig (contrato con /api/tienda/config/)
    api/          cliente HTTP (JWT, refresh), config del servidor
    theme/        tokens, fábrica del tema, fuentes, Providers
    ui/           componentes genéricos (Price, EmptyState, ...)
```

Reglas: `app` importa de `features`; `features` importa de `shared`; `shared` no importa de nadie.
Las features no se importan entre sí, salvo en esta cadena de dependencias (solo hacia la izquierda):
`auth` ← `cart` / `addresses` / `notifications` ← `orders` ← `checkout` / `account` / `admin`.
Excepciones documentadas: `catalog` → `cart` (botón «Agregar al carrito»), `payments` → `auth`/`orders`, `admin` → `payments`, y `store-shell` (header/footer) que une `auth`, `cart`, `catalog` y `notifications`. Estas reglas las vigila `npm run check:arch` (corre también en CI): si necesitas una dependencia nueva entre features, agrégala allí y aquí a propósito.
(`admin/notifications` reutiliza `NotificationItem` para mostrar la vista previa del aviso; el encabezado del panel usa `NotificationBell` para los avisos del personal, p. ej. poco stock, y `admin/inventory` reutiliza el diálogo de existencias de `admin/catalog`.)
Lo global (tema, sesión, carrito) se une en `app/providers.tsx`, que sí puede importar de todo.

## SEO

- `app/sitemap.ts` (genera `/sitemap.xml` con inicio, categorías y productos activos) y `app/robots.ts` (bloquea `/admin`, `/cuenta`, `/carrito`, `/checkout`, acceso y búsqueda y apunta al sitemap). La dirección pública sale de `PUBLIC_URL` (`shared/seo/site.ts`).
- Producto: título, descripción, imagen para redes, canonical y datos estructurados `Product` (JSON-LD con precio y disponibilidad) en `app/(tienda)/producto/[slug]/page.tsx`. Categoría: canonical.
- Páginas privadas llevan `robots: NOINDEX`.

## Paleta universal

- `shared/theme/tokens.ts`: lo FIJO (colores de significado, grises, radios, sombras).
- `ConfiguracionTienda.theme` (backend): lo que CAMBIA por tienda (primario, secundario, fondo, texto, fuente, redondez, claro/oscuro).
- `createStoreTheme()` los une en un solo tema de MUI. Los componentes nunca usan colores sueltos: `color="primary"`, `"promo"`, `sx={{ bgcolor: "background.subtle" }}`.
- Cambiar el color en el admin de Django se refleja en ≤60 s (caché del servidor).

## Variables de entorno
`NEXT_PUBLIC_API_URL` y `API_URL` (ver `.env.example`). Un `.env` por tienda.

## Etiquetas de promoción en el catálogo
`features/catalog/components/PromoBadges.tsx` muestra las promociones vigentes (`product.promotions`) en `ProductCard` (listados) y en `ProductView` (detalle). El alcance por categoría/producto se edita en `features/admin/promotions/PromotionDialog.tsx`.
