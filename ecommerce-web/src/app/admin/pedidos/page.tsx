import type { Metadata } from "next";
import { AdminOrdersList } from "@/features/admin/orders/AdminOrdersList";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Pedidos" };

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const [store, { status }] = await Promise.all([getStoreConfig(), searchParams]);
  return <AdminOrdersList currency={store.currency} initialStatus={status ?? ""} />;
}
