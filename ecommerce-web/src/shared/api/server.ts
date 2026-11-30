import "server-only";

import { API_URL, internalHeaders } from "./internal";

/** GET público desde el servidor de Next. Devuelve null si falla o no existe (nunca lanza). */
export async function serverGet<T>(
  path: string,
  query: Record<string, string | undefined> = {},
  revalidate = 60,
): Promise<T | null> {
  const url = new URL(path, API_URL);
  for (const [k, v] of Object.entries(query)) if (v) url.searchParams.set(k, v);
  try {
    const res = await fetch(url, { headers: internalHeaders(), next: { revalidate } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
