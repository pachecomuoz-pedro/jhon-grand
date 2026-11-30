import { api } from "@/shared/api/http";
import type { TeamMember } from "./types";

const BASE = "/api/auth/admin/team";

export interface MemberInput {
  email?: string;
  first_name: string;
  last_name: string;
  phone: string;
  role: string;
  is_active?: boolean;
  password?: string;
}

export const teamApi = {
  list: () => api<TeamMember[]>(`${BASE}/`),
  create: (data: MemberInput) => api<TeamMember>(`${BASE}/`, { method: "POST", body: data }),
  update: (id: number, data: Partial<MemberInput>) => api<TeamMember>(`${BASE}/${id}/`, { method: "PATCH", body: data }),
  setPassword: (id: number, password: string) => api<void>(`${BASE}/${id}/set-password/`, { method: "POST", body: { password } }),
};
