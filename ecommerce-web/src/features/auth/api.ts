import { api } from "@/shared/api/http";
import type { RegisterData, User } from "./types";

interface Session {
  access: string;
  refresh: string;
  user: User;
}

export const authApi = {
  login: (email: string, password: string) =>
    api<Session>("/api/auth/login/", { method: "POST", body: { email, password }, auth: false }),
  register: (data: RegisterData | FormData) =>
    api<Session>("/api/auth/register/", { method: "POST", body: data, auth: false }),
  /** Envía o corrige la solicitud de alta (multipart con los documentos). */
  submitApplication: (form: FormData) => api<User>("/api/auth/me/application/", { method: "POST", body: form }),
  verifyEmail: (token: string) => api<{ detail: string }>("/api/auth/verify-email/", { method: "POST", body: { token }, auth: false }),
  resendVerification: () => api<{ detail: string }>("/api/auth/verify-email/resend/", { method: "POST" }),
  logout: (refresh: string) =>
    api<void>("/api/auth/logout/", { method: "POST", body: { refresh }, auth: false }),
  me: () => api<User>("/api/auth/me/"),
  updateProfile: (data: { first_name: string; last_name: string; phone: string; accepts_marketing?: boolean }) =>
    api<User>("/api/auth/me/", { method: "PATCH", body: data }),
  /** Cierra las demás sesiones y devuelve tokens nuevos para esta. */
  changePassword: (old_password: string, new_password: string) =>
    api<{ access: string; refresh: string }>("/api/auth/password/change/", { method: "POST", body: { old_password, new_password } }),
  requestPasswordReset: (email: string) =>
    api<{ detail: string }>("/api/auth/password-reset/", { method: "POST", body: { email }, auth: false }),
  confirmPasswordReset: (uid: string, token: string, new_password: string) =>
    api<{ detail: string }>("/api/auth/password-reset/confirm/", { method: "POST", body: { uid, token, new_password }, auth: false }),
  googleLogin: (id_token: string) =>
    api<Session>("/api/auth/google/", { method: "POST", body: { id_token }, auth: false }),
};
