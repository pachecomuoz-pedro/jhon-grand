import type { MetadataRoute } from "next";
import { getCategories, getProducts } from "@/features/catalog/server";
import { getLegalPage } from "@/features/legal/server";
import { siteUrl } from "@/shared/seo/site";

// El catálogo cambia seguido: se genera al pedirlo (con la caché de 60 s de las llamadas al API).
export const dynamic = "force-dynamic";

const MAX_PAGES = 100; // tope de seguridad: 100 páginas × 20 productos

const newest = (dates: (string | undefined)[]) => dates.filter(Boolean).sort().at(-1);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const categories = await getCategories();
  const products: { slug: string; updated_at?: string }[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await getProducts({ page: String(page) });
    products.push(...res.results);
    if (!res.next) break;
  }

  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    // Fecha real: la del cambio más reciente del catálogo (no «hoy» en cada visita).
    { url: `${base}/tienda`, lastModified: newest([...products.map((p) => p.updated_at), ...categories.map((c) => c.updated_at)]), changeFrequency: "daily", priority: 0.9 },
  ];
  for (const c of categories) {
    entries.push({ url: `${base}/categoria/${c.slug}`, lastModified: c.updated_at, changeFrequency: "weekly", priority: 0.7 });
  }
  for (const p of products) {
    entries.push({ url: `${base}/producto/${p.slug}`, lastModified: p.updated_at, changeFrequency: "weekly", priority: 0.8 });
  }
  // Páginas informativas: solo cuando ya tienen el texto real (las plantillas van noindex).
  for (const slug of ["aviso-de-privacidad", "terminos-y-condiciones"]) {
    const page = await getLegalPage(slug);
    if (page && !page.is_template) entries.push({ url: `${base}/${slug}`, lastModified: page.updated_at, changeFrequency: "yearly", priority: 0.3 });
  }
  return entries;
}
