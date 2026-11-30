import type { OrderDetail } from "@/features/orders/types";

export interface StatusAction {
  status: string;
  label: string;
  danger?: boolean;
}

/**
 * Siguientes pasos que se ofrecen para un pedido. Reflejan las reglas del servidor
 * (que es quien decide): recoger en tienda no pasa por «En camino» y el envío no pasa de «Listo» a «Entregado».
 */
export function nextActions(order: Pick<OrderDetail, "status" | "fulfillment">): StatusAction[] {
  const delivery = order.fulfillment === "delivery";
  const cancel: StatusAction = { status: "cancelled", label: "Cancelar pedido", danger: true };
  switch (order.status) {
    case "pending": return [{ status: "confirmed", label: "Confirmar pedido" }, cancel];
    case "confirmed": return [{ status: "preparing", label: "Empezar preparación" }, cancel];
    case "preparing": return [{ status: "ready", label: "Marcar como listo" }, cancel];
    case "ready":
      return [delivery ? { status: "shipped", label: "Enviar (en camino)" } : { status: "delivered", label: "Marcar como entregado" }, cancel];
    case "shipped": return [{ status: "delivered", label: "Marcar como entregado" }];
    default: return [];
  }
}
