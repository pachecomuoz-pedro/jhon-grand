import type { Metadata } from "next";
import { ProductsAdmin } from "@/features/admin/catalog/products/ProductsAdmin";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Productos" };

export default async function AdminProductsPage() {
  const store = await getStoreConfig();
  return <ProductsAdmin currency={store.currency} />;
}
