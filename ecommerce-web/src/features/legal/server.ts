import "server-only";
import { serverGet } from "@/shared/api/server";

export interface LegalPage {
  slug: string;
  title: string;
  body: string;
  /** true mientras conserve los marcadores «[Pegar aquí…]»: aún no tiene el texto del cliente. */
  is_template: boolean;
  updated_at: string;
}

export const getLegalPage = (slug: string) => serverGet<LegalPage>(`/api/tienda/legal/${encodeURIComponent(slug)}/`);
