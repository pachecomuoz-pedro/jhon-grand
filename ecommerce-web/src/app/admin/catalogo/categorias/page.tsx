import type { Metadata } from "next";
import { CategoriesAdmin } from "@/features/admin/catalog/categories/CategoriesAdmin";

export const metadata: Metadata = { title: "Categorías" };

export default function AdminCategoriesPage() {
  return <CategoriesAdmin />;
}
