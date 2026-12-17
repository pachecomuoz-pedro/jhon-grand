import { api } from "@/shared/api/http";
import type { Paginated } from "@/shared/api/types";
import type { OrderDetail, OrderListItem } from "@/features/orders/types";

export interface AdminOrderFilters {
  status?: string;
  payment_status?: string;
  fulfillment?: string;
  search?: string;
  page?: number;
}

const BASE = "/api/pedidos/admin/orders";

export const adminOrdersApi = {
  list: (filters: AdminOrderFilters = {}) => api<Paginated<OrderListItem>>(`${BASE}/`, { query: { ...filters } }),
  get: (number: string) => api<OrderDetail>(`${BASE}/${encodeURIComponent(number)}/`),
  setStatus: (number: string, status: string, note = "") =>
    api<OrderDetail>(`${BASE}/${encodeURIComponent(number)}/status/`, { method: "POST", body: { status, note } }),
  markPaid: (number: string, settledVia?: string) =>
    api<OrderDetail>(`${BASE}/${encodeURIComponent(number)}/mark-paid/`, { method: "POST", body: settledVia ? { settled_via: settledVia } : {} }),
};
