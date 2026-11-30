import { api } from "@/shared/api/http";
import type { AdminBanner, StoreSettings } from "./types";

const BASE = "/api/tienda/admin";

export const settingsApi = {
  get: () => api<StoreSettings>(`${BASE}/config/`),
  update: (form: FormData) => api<StoreSettings>(`${BASE}/config/`, { method: "PATCH", body: form }),

  banners: () => api<AdminBanner[]>(`${BASE}/banners/`),
  createBanner: (form: FormData) => api<AdminBanner>(`${BASE}/banners/`, { method: "POST", body: form }),
  updateBanner: (id: number, form: FormData) => api<AdminBanner>(`${BASE}/banners/${id}/`, { method: "PATCH", body: form }),
  patchBanner: (id: number, data: Partial<Pick<AdminBanner, "is_active" | "order">>) =>
    api<AdminBanner>(`${BASE}/banners/${id}/`, { method: "PATCH", body: data }),
  deleteBanner: (id: number) => api<void>(`${BASE}/banners/${id}/`, { method: "DELETE" }),
};
