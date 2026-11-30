import { api } from "@/shared/api/http";
import type { Paginated } from "@/shared/api/types";
import type { GiftOption, Promotion, PromotionInput } from "./types";

const BASE = "/api/promociones/admin/promotions";

export const promotionsApi = {
  list: (query: { kind?: string; search?: string; page?: number }) => api<Paginated<Promotion>>(`${BASE}/`, { query }),
  create: (data: PromotionInput) => api<Promotion>(`${BASE}/`, { method: "POST", body: data }),
  update: (id: number, data: PromotionInput) => api<Promotion>(`${BASE}/${id}/`, { method: "PATCH", body: data }),
  remove: (id: number) => api<void>(`${BASE}/${id}/`, { method: "DELETE" }),
  giftOptions: (search: string, signal?: AbortSignal) => api<GiftOption[]>(`${BASE}/gift-options/`, { query: { search }, signal }),
};
