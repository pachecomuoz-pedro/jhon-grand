import type { StoreConfig } from "@/shared/config/store-config";

/** Estimación para mostrar en el carrito. La cifra oficial la calcula el servidor al crear el pedido. */
export function estimateShipping(store: Pick<StoreConfig, "checkout" | "modules">, subtotal: number): number {
  if (!store.modules.delivery) return 0;
  const freeFrom = Number(store.checkout.freeShippingFrom ?? 0);
  if (freeFrom > 0 && subtotal >= freeFrom) return 0;
  return Number(store.checkout.shippingFlatRate) || 0;
}
