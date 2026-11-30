import { api } from "@/shared/api/http";
import type { CustomerDetail, CustomerList } from "./types";

export const customersApi = {
  list: (query: { search?: string; segment?: string; ordering?: string; page?: number }, signal?: AbortSignal) =>
    api<CustomerList>("/api/auth/admin/customers/", { query, signal }),
  detail: (id: number, signal?: AbortSignal) => api<CustomerDetail>(`/api/auth/admin/customers/${id}/`, { signal }),
};
