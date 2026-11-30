/**
 * Dónde lleva un aviso. Solo rutas de la tienda o enlaces http(s): nunca «javascript:» ni otros esquemas,
 * aunque el servidor ya los rechaza (defensa en profundidad).
 */
export type LinkTarget = { type: "internal"; href: string } | { type: "external"; href: string } | null;

export function linkTarget(link: string): LinkTarget {
  if (!link) return null;
  if (link.startsWith("/") && !link.startsWith("//") && !/[\s\\]/.test(link)) return { type: "internal", href: link };
  if (/^https?:\/\/\S+$/i.test(link)) return { type: "external", href: link };
  return null;
}
