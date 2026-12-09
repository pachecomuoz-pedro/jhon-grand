import type { Metadata } from "next";
import { LandingEditor } from "@/features/admin/landing/LandingEditor";

export const metadata: Metadata = { title: "Página de inicio" };

export default function LandingAdminPage() {
  return <LandingEditor />;
}
