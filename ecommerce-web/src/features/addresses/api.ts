import { api } from "@/shared/api/http";
import type { Address, AddressInput, MapsLocation } from "./types";

export const addressesApi = {
  list: () => api<Address[]>("/api/auth/addresses/"),
  create: (data: AddressInput) => api<Address>("/api/auth/addresses/", { method: "POST", body: data }),
  update: (id: number, data: Partial<AddressInput>) => api<Address>(`/api/auth/addresses/${id}/`, { method: "PATCH", body: data }),
  /** Ubicación (y propuesta de dirección) a partir de un enlace de Google Maps. */
  locate: (url: string) => api<MapsLocation>("/api/auth/maps/resolve/", { method: "POST", body: { url } }),
  remove: (id: number) => api<void>(`/api/auth/addresses/${id}/`, { method: "DELETE" }),
};
