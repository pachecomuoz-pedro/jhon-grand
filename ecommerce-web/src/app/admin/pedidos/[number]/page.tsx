import type { Metadata } from "next";
import { AdminOrderDetail } from "@/features/admin/orders/AdminOrderDetail";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Detalle del pedido" };

export default async function AdminOrderPage({ params }: { params: Promise<{ number: string }> }) {
  const [store, { number }] = await Promise.all([getStoreConfig(), params]);
  return <AdminOrderDetail number={number} store={store} />;
}
