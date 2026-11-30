import "server-only";

/** Dirección del backend para el servidor de Next (en Docker: http://backend:8000). */
export const API_URL = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/**
 * El servidor de Next habla con el backend por la red interna, pero las URLs de las imágenes
 * que devuelve el backend deben salir con el dominio público de la tienda. Por eso le decimos
 * cuál es (PUBLIC_URL) con los encabezados que un proxy normal enviaría.
 */
export function internalHeaders(): Record<string, string> {
  const raw = process.env.PUBLIC_URL;
  if (!raw) return {};
  try {
    const url = new URL(raw);
    return { "X-Forwarded-Host": url.host, "X-Forwarded-Proto": url.protocol.replace(":", "") };
  } catch {
    return {};
  }
}
