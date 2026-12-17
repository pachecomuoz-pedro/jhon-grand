import type { AddressFields } from "@/features/addresses/types";

export type Fulfillment = "delivery" | "pickup";
export type PaymentMethod = "cash" | "transfer" | "card" | "credit";

export interface OrderItem {
  product_name: string;
  variant_label: string;
  sku: string;
  unit_price: string;
  quantity: number;
  line_total: string;
  is_gift: boolean;
  gift: { name: string; variant: string; slug: string; image: string | null; description: string } | null;
}

export interface OrderHistoryEntry {
  from_status: string;
  to_status: string;
  changed_by_name: string | null;
  note: string;
  created_at: string;
}

export interface OrderListItem {
  number: string;
  customer_name: string;
  customer_email: string;
  status: string;
  status_display: string;
  fulfillment: Fulfillment;
  payment_method: PaymentMethod;
  payment_status: "pending" | "paid" | "refunded";
  total: string;
  item_count: number;
  created_at: string;
  /** Solo pedidos a crédito: plazo elegido y fecha límite de pago (AAAA-MM-DD). */
  credit_days: number | null;
  credit_due_date: string | null;
}

export interface OrderDetail {
  number: string;
  status: string;
  status_display: string;
  fulfillment: Fulfillment;
  payment_method: PaymentMethod;
  payment_status: "pending" | "paid" | "refunded";
  total: string;
  subtotal: string;
  discount_amount: string;
  discount_name: string;
  discount_code: string;
  price_discount_amount: string;
  price_discount_name: string;
  shipping_cost: string;
  item_count: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: Partial<AddressFields> & { latitude?: string | null; longitude?: string | null };
  notes: string;
  paid_at: string | null;
  credit_days: number | null;
  credit_due_date: string | null;
  credit_settled_via: "" | "transfer" | "cash" | "other";
  can_cancel: boolean;
  created_at: string;
  items: OrderItem[];
  history: OrderHistoryEntry[];
}

export interface CheckoutInput {
  fulfillment: Fulfillment;
  payment_method: PaymentMethod;
  address: number | null;
  notes: string;
  credit_days?: number | null;
}
