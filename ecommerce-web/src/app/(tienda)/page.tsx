import Container from "@mui/material/Container";
import { BannerCarousel } from "@/features/catalog/components/BannerCarousel";
import { CategoryChips } from "@/features/catalog/components/CategoryChips";
import { ProductRow } from "@/features/catalog/components/ProductRow";
import { getProducts, getRootCategories } from "@/features/catalog/server";
import { Benefits } from "@/features/store-shell/Benefits";
import { getStoreConfig } from "@/shared/api/config";

export default async function Home() {
  const [store, categories, featured, newest] = await Promise.all([
    getStoreConfig(),
    getRootCategories(),
    getProducts({ featured: "1" }),
    getProducts({ ordering: "newest" }),
  ]);
  return (
    <Container maxWidth={false} sx={{ maxWidth: "1280px !important", py: { xs: 2, md: 3 } }}>
      <BannerCarousel banners={store.banners} />
      <Benefits store={store} />
      {categories.length > 0 && (
        <Container disableGutters sx={{ mt: { xs: 3, md: 5 } }}>
          <CategoryChips categories={categories} />
        </Container>
      )}
      <ProductRow title="Destacados" href="/productos?featured=1" products={featured.results.slice(0, 12)} currency={store.currency} />
      <ProductRow title="Novedades" href="/productos?ordering=newest" products={newest.results.slice(0, 12)} currency={store.currency} />
    </Container>
  );
}
