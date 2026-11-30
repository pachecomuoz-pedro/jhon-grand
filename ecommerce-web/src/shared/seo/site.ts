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
