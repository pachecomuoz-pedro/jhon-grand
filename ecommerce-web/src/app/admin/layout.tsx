import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/features/admin/AdminShell";
import { getStoreConfig } from "@/shared/api/config";

// El panel no debe aparecer en buscadores.
export const metadata: Metadata = { title: { default: "Administración", template: "%s | Administración" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const store = await getStoreConfig();
  return <AdminShell store={{ name: store.name, logo: store.logo, logoDark: store.logo_dark, theme: store.theme }}>{children}</AdminShell>;
}
