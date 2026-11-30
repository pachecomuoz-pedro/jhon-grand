import { api } from "@/shared/api/http";
import type { Paginated } from "@/shared/api/types";
import type { AppNotification } from "./types";

const BASE = "/api/notificaciones";

export const notificationsApi = {
  list: (page = 1, unreadOnly = false) =>
    api<Paginated<AppNotification>>(`${BASE}/`, { query: { page, unread: unreadOnly ? 1 : undefined } }),
  unreadCount: () => api<{ count: number }>(`${BASE}/unread-count/`),
  markRead: (id: number) => api<AppNotification>(`${BASE}/${id}/read/`, { method: "POST" }),
  readAll: () => api<{ count: number }>(`${BASE}/read-all/`, { method: "POST" }),
  remove: (id: number) => api<void>(`${BASE}/${id}/`, { method: "DELETE" }),
};
