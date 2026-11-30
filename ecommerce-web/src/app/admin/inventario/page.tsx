import type { Metadata } from "next";
import { InventoryAdmin } from "@/features/admin/inventory/InventoryAdmin";

export const metadata: Metadata = { title: "Inventario" };

export default function InventoryPage() {
  return <InventoryAdmin />;
}
