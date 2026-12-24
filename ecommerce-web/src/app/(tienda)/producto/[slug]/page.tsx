import Breadcrumbs from "@mui/material/Breadcrumbs";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductView } from "@/features/catalog/components/ProductView";
import { ProductRow } from "@/features/catalog/components/ProductRow";
import { getProduct, getVariantCards } from "@/features/catalog/server";
import { getStoreConfig } from "@/shared/api/config";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ variante?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return { title: "Producto no encontrado" };
  return {
    title: product.name,
    description: product.description.slice(0, 160) || undefined,
    alternates: { canonical: `/producto/${product.slug}` },
    openGraph: { title: product.name, description: product.description.slice(0, 160) || undefined, url: `/producto/${product.slug}`, images: product.image ? [product.image] : undefined },
    twitter: { card: product.image ? "summary_large_image" : "summary" },
  };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const variantId = Number((await searchParams).variante) || undefined;
  const [store, product, related] = await Promise.all([
    getStoreConfig(),
    getProduct(slug),
    getVariantCards({ related_to: slug }),
  ]);
  if (!product) notFound();
  const low = product.promo_min_price ?? product.min_price;
  const high = product.promo_max_price ?? product.max_price;
  const availability = `https://schema.org/${product.in_stock ? "InStock" : "OutOfStock"}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || undefined,
    image: product.image ? [product.image] : undefined,
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    category: product.category.name,
    offers:
      low === high
        ? { "@type": "Offer", price: low, priceCurrency: store.currency, availability }
        : { "@type": "AggregateOffer", lowPrice: low, highPrice: high, priceCurrency: store.currency, availability, offerCount: product.variants.length },
  };
  return (
    <Container maxWidth={false} sx={{ maxWidth: "1280px !important", py: { xs: 2, md: 4 } }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Breadcrumbs sx={{ mb: 2 }}>
        <Link href="/tienda" color="text.secondary">Inicio</Link>
        <Link href={`/categoria/${product.category.slug}`} color="text.secondary">{product.category.name}</Link>
        <Typography color="text.primary" noWrap sx={{ maxWidth: 240 }}>{product.name}</Typography>
      </Breadcrumbs>
      <ProductView key={`${product.id}-${variantId ?? ""}`} product={product} currency={store.currency} initialVariantId={variantId} />
      <ProductRow
        title="Productos relacionados"
        href={`/buscar?q=${encodeURIComponent(product.active_substance)}`}
        products={related.results.slice(0, 12)}
        currency={store.currency}
      />
    </Container>
  );
}
