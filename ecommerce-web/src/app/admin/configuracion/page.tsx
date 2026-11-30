import type { Metadata } from "next";
import { SettingsEditor } from "@/features/admin/settings/SettingsEditor";

export const metadata: Metadata = { title: "Configuración" };

export default function AdminSettingsPage() {
  return <SettingsEditor />;
}
