import type { Metadata } from "next";
import { AddressesManager } from "@/features/account/AddressesManager";

export const metadata: Metadata = { title: "Mis direcciones" };

export default function AddressesPage() {
  return <AddressesManager />;
}
