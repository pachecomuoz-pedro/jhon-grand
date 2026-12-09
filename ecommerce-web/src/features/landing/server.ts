import "server-only";
import { API_URL, internalHeaders } from "@/shared/api/internal";
import type { LandingSection } from "./types";

/** Secciones visibles de la landing, en orden. Se cachea 30 s y nunca rompe la página. */
export async function getLanding(): Promise<LandingSection[]> {
  try {
    const res = await fetch(`${API_URL}/api/landing/`, { headers: internalHeaders(), next: { revalidate: 30 } });
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as { sections: LandingSection[] };
    return body.sections ?? [];
  } catch {
    return [];
  }
}
