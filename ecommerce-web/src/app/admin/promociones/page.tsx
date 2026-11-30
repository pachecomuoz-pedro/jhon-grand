import type { Metadata } from "next";
import { PromotionsAdmin } from "@/features/admin/promotions/PromotionsAdmin";

export const metadata: Metadata = { title: "Promociones" };

export default function PromotionsPage() {
  return <PromotionsAdmin />;
}
