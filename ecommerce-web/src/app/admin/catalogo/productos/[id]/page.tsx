import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductEditor } from "@/features/admin/catalog/products/ProductEditor";

export const metadata: Metadata = { title: "Editar producto" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <ProductEditor productId={id} key={id} />;
}
