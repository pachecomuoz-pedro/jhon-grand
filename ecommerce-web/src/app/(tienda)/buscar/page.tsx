import type { Metadata } from "next";
import { NOINDEX } from "@/shared/seo/site";
import { ProductListing } from "@/features/catalog/components/ProductListing";
import { queryFromParams } from "@/features/catalog/server";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Búsqueda", robots: NOINDEX };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [store, params] = await Promise.all([getStoreConfig(), searchParams]);
  const query = queryFromParams(params);
  return (
    <ProductListing
      title={query.search ? `Resultados para «${query.search}»` : "Buscar"}
      query={query}
      currency={store.currency}
      byVariant
    />
  );
}
