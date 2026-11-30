import { api } from "@/shared/api/http";
import type { PayResult, Payment, SavedCard } from "./types";

export const paymentsApi = {
  cards: () => api<SavedCard[]>("/api/pagos/cards/"),
  addCard: (payment_method_id: string, make_default = false) =>
    api<SavedCard>("/api/pagos/cards/", { method: "POST", body: { payment_method_id, make_default } }),
  setupIntent: () => api<{ client_secret: string }>("/api/pagos/cards/setup-intent/", { method: "POST" }),
  removeCard: (id: number) => api<void>(`/api/pagos/cards/${id}/`, { method: "DELETE" }),
  makeDefault: (id: number) => api<SavedCard>(`/api/pagos/cards/${id}/default/`, { method: "POST" }),
  pay: (number: string, body: { saved_card: number | null; save_card: boolean }) =>
    api<PayResult>(`/api/pagos/orders/${encodeURIComponent(number)}/pay/`, { method: "POST", body }),
  confirm: (number: string, payment_intent_id: string) =>
    api<Payment>(`/api/pagos/orders/${encodeURIComponent(number)}/confirm/`, { method: "POST", body: { payment_intent_id } }),
  history: () => api<Payment[]>("/api/pagos/payments/"),
};
