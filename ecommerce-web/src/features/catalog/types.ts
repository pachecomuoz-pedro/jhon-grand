export interface Category {
  id: number;
  name: string;
  slug: string;
  parent: string | null; // slug del padre
  description: string;
  image: string | null;
  image_active: string | null;
  order: number;
  updated_at?: string;
}

export type { Paginated } from "@/shared/api/types";

export const PAGE_SIZE = 20;

export interface PromoBadge {
  id: number;
  kind: "coupon" | "automatic" | "gift";
  label: string;
  /** null = aplica a todas las variantes; si no, ids de las que cubre. */
  variant_ids: number[] | null;
}

export interface ProductListItem {
  id: number;
  name: string;
  slug: string;
  brand: string;
  category: { id: number; name: string; slug: string };
  updated_at?: string;
  image: string | null;
  min_price: string;
  max_price: string;
  promo_min_price: string | null;
  promo_max_price: string | null;
  in_stock: boolean;
  is_featured: boolean;
  cold_chain: boolean;
  promotions: PromoBadge[];
  /** Solo en las tarjetas de la búsqueda: cada variante es su propia tarjeta. */
  variant_id?: number | null;
  variant_label?: string;
}

export interface Variant {
  id: number;
  sku: string;
  options: Record<string, string>;
  price: string;
  compare_at_price: string | null;
  promo_price: string | null;
  in_stock: boolean;
  barcode: string;
  description: string;
  vat_rate: string | null;
  max_public_price: string | null;
  units_per_case: number | null;
}

export interface ProductImage {
  id: number;
  image: string;
  alt_text: string;
  variant: number | null;
}

export interface ProductDetail extends ProductListItem {
  active_substance: string;
  laboratory: string;
  /** Descripción de la primera variante que la tenga (SEO); la ficha muestra la de la variante elegida. */
  description: string;
  specs: Record<string, unknown> | unknown[] | null;
  option_names: string[];
  variants: Variant[];
  images: ProductImage[];
}

/** Parámetros de listado que entiende GET /api/catalogo/products/. */
export interface ProductQuery {
  category?: string;
  search?: string;
  min_price?: string;
  max_price?: string;
  featured?: string;
  related_to?: string;
  ordering?: string;
  page?: string;
}
