import type { Metadata } from "next";
import { PaymentsAdmin } from "@/features/admin/payments/PaymentsAdmin";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Pagos" };

export default async function AdminPaymentsPage() {
  const store = await getStoreConfig();
  return <PaymentsAdmin currency={store.currency} />;
}
