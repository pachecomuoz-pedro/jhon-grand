import type { Paginated } from "@/shared/api/types";

export type Segment = "none" | "inactive" | "vip" | "recurrent" | "new";

export interface CustomerRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  joined: string;
  is_active: boolean;
  accepts_marketing: boolean;
  /** Días de crédito autorizados (0 = sin crédito). */
  credit_days: number;
  orders_count: number;
  total_spent: string;
  last_order_at: string | null;
  segment: Segment;
  segment_label: string;
  abandoned_cart: boolean;
}

export type CustomerSummary = Record<Segment | "abandoned" | "total", number>;

export interface CustomerList extends Paginated<CustomerRow> {
  summary: CustomerSummary;
}

export interface CustomerAddress {
  id: number; label: string; recipient_name: string; phone: string;
  street: string; exterior_number: string; interior_number: string; neighborhood: string;
  city: string; state: string; postal_code: string; references: string; is_default: boolean;
}

export interface CustomerOrder {
  number: string; created_at: string; status: string; status_label: string; payment_status: string; total: string;
}

export interface CustomerDetail extends CustomerRow {
  cart_items: number;
  stats: {
    orders_count: number; cancelled_count: number; total_spent: string; average_ticket: string;
    first_order_at: string | null; last_order_at: string | null; favorite_payment: string | null;
    top_products: { name: string; units: number }[];
  };
  addresses: CustomerAddress[];
  orders: CustomerOrder[];
}

export const SEGMENT_CHIP: Record<Segment, { color: "default" | "success" | "warning" | "info" | "secondary" }> = {
  none: { color: "default" },
  inactive: { color: "warning" },
  vip: { color: "secondary" },
  recurrent: { color: "success" },
  new: { color: "info" },
};
