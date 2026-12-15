import { api } from "@/shared/api/http";
import type { CustomerDetail, CustomerList } from "./types";

export const customersApi = {
  list: (query: { search?: string; segment?: string; ordering?: string; page?: number }, signal?: AbortSignal) =>
    api<CustomerList>("/api/auth/admin/customers/", { query, signal }),
  create: (body: { email: string; first_name: string; last_name: string; phone: string; password: string }) =>
    api<{ id: number; email: string }>("/api/auth/admin/customers/", { method: "POST", body }),
  detail: (id: number, signal?: AbortSignal) => api<CustomerDetail>(`/api/auth/admin/customers/${id}/`, { signal }),
};
