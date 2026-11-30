export type StockLevel = "ok" | "low" | "out" | "untracked";

export interface InventoryRow {
  id: number;
  product_id: number;
  product: string;
  category: string;
  variant: string;
  sku: string | null;
  stock: number;
  track_inventory: boolean;
  is_active: boolean;
  level: StockLevel;
  image: string | null;
}

export interface InventoryResponse {
  summary: { threshold: number; variants: number; out: number; low: number };
  top: InventoryRow[];
  count: number;
  next: string | null;
  previous: string | null;
  results: InventoryRow[];
}
