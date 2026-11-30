import { api } from "@/shared/api/http";
import type { Paginated } from "@/shared/api/types";
import type { Audience, Campaign, CampaignInput, CustomerOption } from "./types";

const BASE = "/api/notificaciones/admin/campaigns";

export const campaignsApi = {
  list: (page = 1) => api<Paginated<Campaign>>(`${BASE}/`, { query: { page } }),
  send: (data: CampaignInput) => api<Campaign>(`${BASE}/`, { method: "POST", body: data }),
  audienceCount: (audience: Exclude<Audience, "users">, promotional: boolean, signal?: AbortSignal) =>
    api<{ count: number }>(`${BASE}/audience/`, { query: { audience, promotional: promotional ? 1 : 0 }, signal }),
  customers: (search: string, signal?: AbortSignal) => api<CustomerOption[]>(`${BASE}/customers/`, { query: { search }, signal }),
};
