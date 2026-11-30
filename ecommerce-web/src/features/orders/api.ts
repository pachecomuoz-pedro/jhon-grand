import { api } from "@/shared/api/http";
import type { Paginated } from "@/shared/api/types";
import type { CheckoutInput, OrderDetail, OrderListItem } from "./types";

export const ordersApi = {
  checkout: (data: CheckoutInput) => api<OrderDetail>("/api/pedidos/checkout/", { method: "POST", body: data }),
  list: (page = 1) => api<Paginated<OrderListItem>>("/api/pedidos/orders/", { query: { page } }),
  cancel: (number: string) => api<OrderDetail>(`/api/pedidos/orders/${encodeURIComponent(number)}/cancel/`, { method: "POST" }),
  get: (number: string) => api<OrderDetail>(`/api/pedidos/orders/${encodeURIComponent(number)}/`),
};
