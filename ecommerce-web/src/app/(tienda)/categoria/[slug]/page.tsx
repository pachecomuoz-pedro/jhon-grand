import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryPill } from "@/features/catalog/components/CategoryPill";
import { CategoryPills } from "@/features/catalog/components/CategoryPills";
import { ProductListing } from "@/features/catalog/components/ProductListing";
import { getCategory, getSubcategories, queryFromParams } from "@/features/catalog/server";
import { getStoreConfig } from "@/shared/api/config";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = await getCategory((await params).slug);
  return {
    title: category?.name ?? "Categoría",
    description: category?.description || undefined,
    alternates: category ? { canonical: `/categoria/${category.slug}` } : undefined,
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const [store, category, children, query] = await Promise.all([
    getStoreConfig(),
    getCategory(slug),
    getSubcategories(slug),
    searchParams.then(queryFromParams),
  ]);
  if (!category) notFound();
  return (
    <ProductListing
      title={category.name}
      heading={<CategoryPill category={category} active static />}
      subtitle={category.description}
      query={{ ...query, category: slug }}
      currency={store.currency}
      above={<CategoryPills categories={children} />}
    />
  );
}
