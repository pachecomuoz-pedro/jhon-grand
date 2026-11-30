import "server-only";
import { DEFAULT_STORE_CONFIG, type StoreConfig } from "@/shared/config/store-config";

import { API_URL, internalHeaders } from "./internal";

/** Configuración de la tienda para el servidor. Se cachea 60 s y nunca rompe la página. */
export async function getStoreConfig(): Promise<StoreConfig> {
  try {
    const res = await fetch(`${API_URL}/api/tienda/config/`, { headers: internalHeaders(), next: { revalidate: 60 } });
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as Partial<StoreConfig>;
    return {
      ...DEFAULT_STORE_CONFIG,
      ...data,
      theme: { ...DEFAULT_STORE_CONFIG.theme, ...data.theme },
    };
  } catch {
    return DEFAULT_STORE_CONFIG;
  }
}
