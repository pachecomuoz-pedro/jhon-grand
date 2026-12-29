import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryPill } from "@/features/catalog/components/CategoryPill";
import { CategoryPills } from "@/features/catalog/components/CategoryPills";
import { ProductListing } from "@/features/catalog/components/ProductListing";
import { getCategory, getSubcategories, queryFromParams } from "@/features/catalog/server";
import { getStoreConfig } from "@/shared/api/config";
import { breadcrumbLd, clip, jsonLdHtml, shareImage } from "@/shared/seo/site";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [store, category] = await Promise.all([getStoreConfig(), getCategory((await params).slug)]);
  if (!category) return { title: "Categoría" };
  const suffix = store.seo.categorySuffix;
  const heading = suffix ? `${category.name} ${suffix}` : category.name;
  const description = clip(category.description || `${heading}. Consulta el catálogo de ${store.name}.`);
  return {
    title: heading,
    description,
    alternates: { canonical: `/categoria/${category.slug}` },
    openGraph: { title: heading, description, url: `/categoria/${category.slug}`, images: category.image ? [category.image] : shareImage(store) },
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
  const crumbs = breadcrumbLd([{ name: "Inicio", path: "/" }, { name: "Catálogo", path: "/tienda" }, { name: category.name, path: `/categoria/${category.slug}` }]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(crumbs)} />
      <ProductListing
        title={category.name}
        heading={<CategoryPill category={category} active static />}
        subtitle={category.description}
        query={{ ...query, category: slug }}
        currency={store.currency}
        above={<CategoryPills categories={children} />}
      />
    </>
  );
}
