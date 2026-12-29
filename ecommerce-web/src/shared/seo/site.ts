import "server-only";

/** Dirección pública de la tienda (la que ven los buscadores). En Docker viene de PUBLIC_URL. */
export function siteUrl(): string {
  const raw = process.env.PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  try {
    return new URL(raw).origin;
  } catch {
    return "http://localhost:3000";
  }
}

/** Páginas privadas o sin valor para buscadores: se marcan con `robots` en su metadata. */
export const NOINDEX = { index: false, follow: false } as const;

/** Imagen para compartir (1200×630 si se subió; si no, el logotipo). */
export function shareImage(store: { name: string; seo: { image: string | null }; logo: string | null }) {
  const url = store.seo.image ?? store.logo;
  return url ? [{ url, alt: store.name, ...(store.seo.image ? { width: 1200, height: 630 } : {}) }] : undefined;
}

/** Recorta un texto a ~160 caracteres sin partir palabras (descripciones de Google). */
export function clip(text: string, max = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return t.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}

/** <script type="application/ld+json"> seguro: el JSON no puede cerrar la etiqueta. */
export const jsonLdHtml = (data: unknown) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });

/** BreadcrumbList de schema.org con URLs absolutas. */
export function breadcrumbLd(items: { name: string; path: string }[]) {
  const base = siteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${base}${it.path}` })),
  };
}
