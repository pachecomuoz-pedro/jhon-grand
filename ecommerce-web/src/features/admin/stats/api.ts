import { api } from "@/shared/api/http";
import type { SalesStats } from "./types";

export const statsApi = {
  sales: (days: 7 | 30 | 90) => api<SalesStats>("/api/pedidos/admin/stats/", { query: { days } }),
};
