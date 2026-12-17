import type { Metadata } from "next";
import { CreditsAdmin } from "@/features/admin/credits/CreditsAdmin";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Créditos" };

export default async function AdminCreditsPage() {
  const store = await getStoreConfig();
  return <CreditsAdmin currency={store.currency} />;
}
