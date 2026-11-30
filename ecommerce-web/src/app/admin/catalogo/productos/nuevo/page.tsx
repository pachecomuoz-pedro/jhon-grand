import type { Metadata } from "next";
import { ProductEditor } from "@/features/admin/catalog/products/ProductEditor";

export const metadata: Metadata = { title: "Nuevo producto" };

export default function NewProductPage() {
  return <ProductEditor />;
}
