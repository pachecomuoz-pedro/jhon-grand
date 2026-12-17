import { api } from "@/shared/api/http";
import type { CustomerDetail, CustomerList } from "./types";

export const customersApi = {
  list: (query: { search?: string; segment?: string; ordering?: string; page?: number }, signal?: AbortSignal) =>
    api<CustomerList>("/api/auth/admin/customers/", { query, signal }),
  create: (body: { email: string; first_name: string; last_name: string; phone: string; password: string; credit_days?: number }) =>
    api<{ id: number; email: string }>("/api/auth/admin/customers/", { method: "POST", body }),
  setCredit: (id: number, credit_days: number) =>
    api<CustomerDetail>(`/api/auth/admin/customers/${id}/`, { method: "PATCH", body: { credit_days } }),
  detail: (id: number, signal?: AbortSignal) => api<CustomerDetail>(`/api/auth/admin/customers/${id}/`, { signal }),
};
