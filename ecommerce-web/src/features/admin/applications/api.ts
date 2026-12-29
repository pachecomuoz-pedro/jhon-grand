import { api } from "@/shared/api/http";
import { tokenStore } from "@/shared/api/tokens";
import type { Paginated } from "@/shared/api/types";

export type AppStatus = "pending" | "approved" | "rejected";

export interface ApplicationRow {
  id: number; email: string; name: string; phone: string; business_name: string; tax_id: string;
  establishment_type: string; status: AppStatus; submitted_at: string | null; reviewed_at: string | null;
}
export interface ApplicationDoc { id: number; kind: string; label: string; original_name: string; content_type: string; size: number }
export interface ApplicationDetail extends ApplicationRow {
  rejection_reason: string; email_verified: boolean; reviewed_by: string | null; documents: ApplicationDoc[];
  address: { street: string; exterior_number: string; interior_number: string; neighborhood: string; city: string; state: string; postal_code: string; references: string } | null;
}
export type ApplicationList = Paginated<ApplicationRow> & { counts: Record<AppStatus, number> };

const BASE = "/api/auth/admin/applications";
const API_BASE = process.env.NEXT_PUBLIC_API_URL === "same-origin" ? "" : (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000");

export const applicationsApi = {
  list: (query: { status?: string; search?: string; page?: number }, signal?: AbortSignal) => api<ApplicationList>(`${BASE}/`, { query, signal }),
  detail: (id: number) => api<ApplicationDetail>(`${BASE}/${id}/`),
  approve: (id: number) => api<ApplicationDetail>(`${BASE}/${id}/approve/`, { method: "POST" }),
  reject: (id: number, reason: string) => api<ApplicationDetail>(`${BASE}/${id}/reject/`, { method: "POST", body: { reason } }),
  /** Los documentos exigen el token: se descargan con fetch y se abren desde un blob (no hay enlace público). */
  async openDocument(id: number, docId: number): Promise<void> {
    const win = window.open("", "_blank");
    const res = await fetch(`${API_BASE}${BASE}/${id}/documents/${docId}/`, { headers: { Authorization: `Bearer ${tokenStore.getAccess()}` } });
    if (!res.ok) { win?.close(); throw new Error(String(res.status)); }
    const url = URL.createObjectURL(await res.blob());
    if (win) win.location.href = url; else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
