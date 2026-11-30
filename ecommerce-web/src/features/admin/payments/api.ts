import { api } from "@/shared/api/http";
import type { Paginated } from "@/shared/api/types";
import type { StaffPayment } from "@/features/payments/types";

export interface AdminPaymentFilters {
  status?: string;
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
  refund: (id: number, body: RefundInput) => api<StaffPayment>(`${BASE}/${id}/refund/`, { method: "POST", body }),
};
