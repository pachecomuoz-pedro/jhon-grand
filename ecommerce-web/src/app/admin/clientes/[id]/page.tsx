import type { Metadata } from "next";
import { CustomerDetail } from "@/features/admin/customers/CustomerDetail";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Cliente" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const [store, { id }] = await Promise.all([getStoreConfig(), params]);
  return <CustomerDetail id={Number(id)} currency={store.currency} />;
}
