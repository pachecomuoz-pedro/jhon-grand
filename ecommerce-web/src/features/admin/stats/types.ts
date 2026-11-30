export interface DayStat { date: string; orders: number; sales: string }

export interface LowStockItem { id: number; product_id: number; name: string; variant: string; sku: string | null; stock: number }

export interface SalesStats {
  days: 7 | 30 | 90;
  today: { orders: number; sales: string };
  period: { orders: number; sales: string; average_ticket: string; collected: string; to_collect: string };
  previous: { orders: number; sales: string };
  daily: DayStat[];
  by_status: Record<string, number>;
  by_fulfillment: Record<string, number>;
  by_payment_method: Record<string, number>;
  top_products: { name: string; quantity: number; revenue: string }[];
  low_stock: { threshold: number; out_of_stock: number; items: LowStockItem[] } | null;
}
