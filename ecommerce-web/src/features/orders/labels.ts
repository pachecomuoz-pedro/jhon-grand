import type { Fulfillment, PaymentMethod } from "./types";

export const FULFILLMENT_LABEL: Record<Fulfillment, string> = { delivery: "Envío a domicilio", pickup: "Recoger en tienda" };
export const PAYMENT_LABEL: Record<PaymentMethod, string> = { cash: "Efectivo", transfer: "Transferencia", card: "Tarjeta", credit: "Crédito" };
export const SETTLED_VIA_LABEL = { transfer: "Transferencia", cash: "Efectivo", other: "Otro" } as const;
export const PAYMENT_STATUS_LABEL = { pending: "Pago pendiente", paid: "Pagado", refunded: "Reembolsado" } as const;

export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente", confirmed: "Confirmado", preparing: "En preparación", ready: "Listo",
  shipped: "En camino", delivered: "Entregado", cancelled: "Cancelado",
};
