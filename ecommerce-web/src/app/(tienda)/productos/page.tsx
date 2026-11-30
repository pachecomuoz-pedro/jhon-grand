import type { Metadata } from "next";
import { ProductListing } from "@/features/catalog/components/ProductListing";
import { queryFromParams } from "@/features/catalog/server";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Productos" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [store, params] = await Promise.all([getStoreConfig(), searchParams]);
  const query = queryFromParams(params);
  return <ProductListing title={query.featured ? "Destacados" : "Todos los productos"} query={query} currency={store.currency} />;
}
