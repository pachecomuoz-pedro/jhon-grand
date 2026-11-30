import { api } from "@/shared/api/http";
import type { Cart, GuestEntry } from "./types";

export const cartApi = {
  get: () => api<Cart>("/api/pedidos/cart/"),
  add: (variant: number, quantity = 1) =>
    api<Cart>("/api/pedidos/cart/items/", { method: "POST", body: { variant, quantity } }),
  setQuantity: (itemId: number, quantity: number) =>
    api<Cart>(`/api/pedidos/cart/items/${itemId}/`, { method: "PATCH", body: { quantity } }),
  remove: (itemId: number) => api<Cart>(`/api/pedidos/cart/items/${itemId}/`, { method: "DELETE" }),
  applyCoupon: (code: string) => api<Cart>("/api/pedidos/cart/coupon/", { method: "POST", body: { code } }),
  removeCoupon: () => api<Cart>("/api/pedidos/cart/coupon/", { method: "DELETE" }),
  clear: () => api<Cart>("/api/pedidos/cart/", { method: "DELETE" }),
  merge: (entries: GuestEntry[]) =>
    api<Cart>("/api/pedidos/cart/merge/", {
      method: "POST",
      body: { items: entries.map((e) => ({ variant: e.variant, quantity: e.quantity })) },
    }),
};
