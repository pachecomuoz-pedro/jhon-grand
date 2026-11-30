import type { Metadata } from "next";
import { CustomersAdmin } from "@/features/admin/customers/CustomersAdmin";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Clientes" };

export default async function CustomersPage() {
  const store = await getStoreConfig();
  return <CustomersAdmin currency={store.currency} />;
}
