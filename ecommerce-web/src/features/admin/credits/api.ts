import { api } from "@/shared/api/http";
import type { Paginated } from "@/shared/api/types";

export interface CreditRow {
  number: string;
  customer_name: string;
  customer_email: string;
  total: string;
  created_at: string;
  status: string;
  credit_days: number | null;
  credit_due_date: string | null;
  /** Días que faltan para el vencimiento (negativo = ya venció). */
  days_left: number | null;
  overdue: boolean;
}

export interface CreditList extends Paginated<CreditRow> {
  summary: { count: number; pending_amount: string; overdue_amount: string; overdue_count: number };
}

export const adminCreditsApi = {
  list: (query: { search?: string; overdue?: string; page?: number }, signal?: AbortSignal) =>
    api<CreditList>("/api/pedidos/admin/credits/", { query, signal }),
  markPaid: (number: string, settled_via: string) =>
    api(`/api/pedidos/admin/orders/${encodeURIComponent(number)}/mark-paid/`, { method: "POST", body: { settled_via } }),
};
