import type { Metadata } from "next";
import { ApplicationsAdmin } from "@/features/admin/applications/ApplicationsAdmin";

export const metadata: Metadata = { title: "Solicitudes" };

export default function ApplicationsPage() {
  return <ApplicationsAdmin />;
}
