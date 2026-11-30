import type { Metadata } from "next";
import { OrdersList } from "@/features/orders/OrdersList";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Mis pedidos" };

export default async function OrdersPage() {
  const store = await getStoreConfig();
  return <OrdersList currency={store.currency} />;
}
