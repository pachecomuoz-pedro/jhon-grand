import { api } from "@/shared/api/http";
import type { AdminSection, Data, SchemaSection, UploadedAsset } from "./types";

const BASE = "/api/landing/admin";

export const landingApi = {
  get: () => api<{ schema: SchemaSection[]; sections: AdminSection[] }>(`${BASE}/`),
  save: (key: string, body: { enabled?: boolean; data?: Data }) => api<AdminSection>(`${BASE}/sections/${key}/`, { method: "PUT", body }),
  reset: (key: string) => api<void>(`${BASE}/sections/${key}/`, { method: "DELETE" }),
  order: (keys: string[]) => api<{ keys: string[] }>(`${BASE}/order/`, { method: "PUT", body: { keys } }),
  upload: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api<UploadedAsset>(`${BASE}/assets/`, { method: "POST", body: form });
  },
};
