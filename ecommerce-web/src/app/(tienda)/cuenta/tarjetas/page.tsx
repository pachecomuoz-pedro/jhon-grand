import type { Metadata } from "next";
import { SavedCardsManager } from "@/features/payments/SavedCardsManager";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Mis tarjetas" };

export default async function CardsPage() {
  return <SavedCardsManager store={await getStoreConfig()} />;
}
