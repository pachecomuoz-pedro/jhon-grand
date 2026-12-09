export interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  parent: number | null;
  description: string;
  image: string | null;
  image_active: string | null;
  order: number;
  is_active: boolean;
}

export interface AdminVariant {
  id: number;
  product: number;
  sku: string | null;
  barcode: string;
  options: Record<string, string>;
  price: string;
  compare_at_price: string | null;
  track_inventory: boolean;
  stock: number;
  is_active: boolean;
}

export interface AdminImage {
  id: number;
  product: number;
  variant: number | null;
  image: string;
  alt_text: string;
  order: number;
}

export interface AdminProduct {
  id: number;
  name: string;
  slug: string;
  category: number;
  brand: string;
  active_substance: string;
  laboratory: string;
  barcode: string;
  vat_rate: string | null;
  max_public_price: string | null;
  units_per_case: number | null;
  cold_chain: boolean;
  description: string;
  specs: Record<string, unknown>;
  option_names: string[];
  is_active: boolean;
  is_featured: boolean;
  variants: AdminVariant[];
  images: AdminImage[];
}

export interface AdminMovement {
  id: number;
  variant: number;
  quantity: number;
  reason: string;
  note: string;
  stock_after: number;
  created_by: number | null;
  created_at: string;
}
