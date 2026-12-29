import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { visuallyHidden } from "@mui/utils";
import type { Metadata } from "next";
import { BannerCarousel } from "@/features/catalog/components/BannerCarousel";
import { CategoryMenu } from "@/features/catalog/components/CategoryMenu";
import { ProductRow } from "@/features/catalog/components/ProductRow";
import { getCategories, getRootCategories, getVariantCards } from "@/features/catalog/server";
import { Benefits } from "@/features/store-shell/Benefits";
import { getStoreConfig } from "@/shared/api/config";
import { shareImage } from "@/shared/seo/site";

export async function generateMetadata(): Promise<Metadata> {
  const store = await getStoreConfig();
  const title = store.seo.catalogTitle || `Catálogo | ${store.name}`;
  const description = store.seo.catalogDescription || store.description || store.slogan || `Consulta el catálogo de ${store.name} y haz tu pedido en línea.`;
  return { title: { absolute: title }, description, alternates: { canonical: "/tienda" }, openGraph: { title, description, url: "/tienda", images: shareImage(store) } };
}

export default async function Home() {
  const [store, categories, allCategories, featured, newest] = await Promise.all([
    getStoreConfig(),
    getRootCategories(),
    getCategories(),
    getVariantCards({ featured: "1" }),
    getVariantCards({ ordering: "newest" }),
  ]);
  return (
    <Container maxWidth={false} sx={{ maxWidth: "1280px !important", py: { xs: 2, md: 3 } }}>
      <Typography variant="h1" sx={visuallyHidden}>{store.seo.catalogTitle.split("|")[0].trim() || `Catálogo de ${store.name}`}</Typography>
      <BannerCarousel banners={store.banners} />
      <Benefits store={store} />
      {categories.length > 0 && (
        <Container disableGutters sx={{ mt: { xs: 3, md: 5 } }}>
          <CategoryMenu roots={categories} all={allCategories} />
        </Container>
      )}
      <ProductRow title="Destacados" href="/productos?featured=1" products={featured.results.slice(0, 12)} currency={store.currency} />
      <ProductRow title="Novedades" href="/productos?ordering=newest" products={newest.results.slice(0, 12)} currency={store.currency} />
    </Container>
  );
}
