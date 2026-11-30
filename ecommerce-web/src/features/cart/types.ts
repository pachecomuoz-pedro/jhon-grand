export interface CartItem {
  id: number;
  product: { id: number; name: string; slug: string; image: string | null };
  variant: { id: number; sku: string; options: Record<string, string> };
  quantity: number;
  unit_price: string;
  line_total: string;
  issue: string | null;
}

export interface GiftInfo {
  name: string;
  variant: string;
  slug: string;
  image: string | null;
  description: string;
  quantity: number;
}

export interface CartDiscount {
  name: string;
  kind: "coupon" | "automatic" | "gift";
  code: string;
  amount: string;
  gift: GiftInfo | null;
}

export interface Cart {
  items: CartItem[];
  item_count: number;
  subtotal: string;
  discount: CartDiscount | null;
  /** Descuentos automáticos en % (precio): siempre aplican, aparte del cupón/regalo. */
  price_discount: { name: string; amount: string } | null;
  coupon_code: string;
  coupon_error: string;
  has_issues: boolean;
}

/** Copia mínima del producto para poder mostrar el carrito de invitado sin consultar al servidor. */
export interface GuestSnapshot {
  name: string;
  slug: string;
  image: string | null;
  price: string;
  options: Record<string, string>;
}

/** Carrito de invitado (navegador). Al iniciar sesión solo viajan variante y cantidad: el servidor pone los precios. */
export interface GuestEntry {
  variant: number;
  quantity: number;
  snapshot?: GuestSnapshot;
}

/** Línea de carrito unificada: la pantalla no distingue entre invitado y cliente con sesión. */
export interface CartLine {
  key: string;
  variantId: number;
  itemId: number | null; // id en el servidor (solo con sesión)
  name: string;
  slug: string;
  image: string | null;
  options: Record<string, string>;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  issue: string | null;
}
