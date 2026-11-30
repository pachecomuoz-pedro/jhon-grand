import type { Metadata } from "next";
import { OrderDetailView } from "@/features/orders/OrderDetailView";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Detalle del pedido" };

export default async function OrderPage({ params }: { params: Promise<{ number: string }> }) {
  const [store, { number }] = await Promise.all([getStoreConfig(), params]);
  return <OrderDetailView number={number} store={store} />;
}
