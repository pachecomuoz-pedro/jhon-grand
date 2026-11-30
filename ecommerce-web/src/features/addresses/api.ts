import { api } from "@/shared/api/http";
import type { Address, AddressInput } from "./types";

export const addressesApi = {
  list: () => api<Address[]>("/api/auth/addresses/"),
  create: (data: AddressInput) => api<Address>("/api/auth/addresses/", { method: "POST", body: data }),
  update: (id: number, data: Partial<AddressInput>) => api<Address>(`/api/auth/addresses/${id}/`, { method: "PATCH", body: data }),
  remove: (id: number) => api<void>(`/api/auth/addresses/${id}/`, { method: "DELETE" }),
};
