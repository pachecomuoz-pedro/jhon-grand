import { api } from "@/shared/api/http";
import type { Paginated } from "@/shared/api/types";
import type { LedgerRow, StaffPayment } from "@/features/payments/types";

export interface AdminPaymentFilters {
  status?: string;
  method?: string;
  search?: string;
  order?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
}

export interface RefundInput {
  amount?: string | null;
  reason: string;
  note: string;
}

const BASE = "/api/pagos/admin/payments";

export const adminPaymentsApi = {
  list: (filters: AdminPaymentFilters = {}) => api<Paginated<StaffPayment>>(`${BASE}/`, { query: { ...filters } }),
  /** Registro unificado: tarjeta, transferencia y efectivo. */
  ledger: (filters: AdminPaymentFilters = {}) => api<Paginated<LedgerRow>>("/api/pagos/admin/registro/", { query: { ...filters } }),
  refund: (id: number, body: RefundInput) => api<StaffPayment>(`${BASE}/${id}/refund/`, { method: "POST", body }),
};
