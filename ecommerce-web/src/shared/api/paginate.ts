import { api } from "./http";
import type { Paginated } from "./types";

/** Trae todas las páginas de un listado (para catálogos chicos que se muestran completos, como categorías). */
export async function fetchAll<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; ; page++) {
    const data = await api<Paginated<T>>(path, { query: { ...query, page } });
    out.push(...data.results);
    if (!data.next) return out;
  }
}
