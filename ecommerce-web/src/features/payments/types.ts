export interface SavedCard {
  id: number;
  brand: string;
  last4: string;
  exp_month: number;
  exp_year: number;
  funding: string;
  is_default: boolean;
  is_expired: boolean;
}

export type PaymentStatus =
  | "requires_payment_method" | "requires_action" | "processing" | "succeeded"
  | "failed" | "canceled" | "partially_refunded" | "refunded";

export interface Payment {
  id: number;
  order_number: string;
  amount: string;
  currency: string;
  status: PaymentStatus;
  status_display: string;
  card_brand: string;
  card_last4: string;
  refunded_amount: string;
  failure_message: string;
  receipt_url: string;
  paid_at: string | null;
  created_at: string;
}

/** Respuesta de «pagar»: el client_secret es lo que Stripe.js necesita para confirmar. */
export interface PayResult extends Payment {
  client_secret: string | null;
}

export interface Refund {
  id: number;
  amount: string;
  reason: string;
  reason_display: string;
  status: string;
  note: string;
  created_by_name: string | null;
  created_at: string;
}

export interface StaffPayment extends Payment {
  stripe_payment_intent_id: string;
  stripe_charge_id: string;
  failure_code: string;
  card_exp_month: number | null;
  card_exp_year: number | null;
  customer_name: string;
  customer_email: string;
  refundable_amount: string;
  refunds: Refund[];
}
