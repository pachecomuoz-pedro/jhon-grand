export type PromoKind = "coupon" | "automatic" | "gift";
export type PromoStatus = "active" | "inactive" | "scheduled" | "expired" | "exhausted";

export interface Promotion {
  id: number;
  name: string;
  kind: PromoKind;
  code: string;
  discount_type: "percent" | "fixed" | "";
  value: string;
  max_discount: string | null;
  min_subtotal: string;
  buy_quantity: number | null;
  gift_variant: number | null;
  gift_name: string | null;
  categories: number[];
  products: number[];
  variants: number[];
  variant_names: { id: number; name: string }[];
  scope_label: string;
  category_names: { id: number; name: string }[];
  product_names: { id: number; name: string }[];
  starts_at: string | null;
  ends_at: string | null;
  max_redemptions: number | null;
  max_per_customer: number | null;
  is_active: boolean;
  used_count: number;
  status: PromoStatus;
  created_at: string;
}

export interface GiftOption { id: number; label: string; stock: number; track_inventory: boolean }

export const KIND_LABEL: Record<PromoKind, string> = {
  coupon: "Cupón",
  automatic: "Descuento automático",
  gift: "Regalo por compra",
};

export const STATUS_LABEL: Record<PromoStatus, { label: string; color: "success" | "default" | "info" | "warning" | "error" }> = {
  active: { label: "Activa", color: "success" },
  inactive: { label: "Desactivada", color: "default" },
  scheduled: { label: "Programada", color: "info" },
  expired: { label: "Vencida", color: "warning" },
  exhausted: { label: "Agotada", color: "error" },
};

export type PromotionInput = Partial<Omit<Promotion, "id" | "used_count" | "status" | "created_at" | "gift_name" | "scope_label" | "category_names" | "product_names" | "variant_names">>;
