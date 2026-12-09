import type { MetadataRoute } from "next";
import { getCategories, getProducts } from "@/features/catalog/server";
import { siteUrl } from "@/shared/seo/site";

// El catálogo cambia seguido: se genera al pedirlo (con la caché de 60 s de las llamadas al API).
export const dynamic = "force-dynamic";

const MAX_PAGES = 100; // tope de seguridad: 100 páginas × 20 productos

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/tienda`, changeFrequency: "daily", priority: 0.9 },
  ];

  for (const c of await getCategories()) {
    entries.push({ url: `${base}/categoria/${c.slug}`, changeFrequency: "weekly", priority: 0.7 });
  }

  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await getProducts({ page: String(page) });
    for (const p of res.results) {
      entries.push({ url: `${base}/producto/${p.slug}`, changeFrequency: "weekly", priority: 0.8 });
    }
    if (!res.next) break;
  }
  return entries;
}
