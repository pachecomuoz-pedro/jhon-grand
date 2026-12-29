import type { Metadata } from "next";
import { LegalEditor } from "@/features/admin/legal/LegalEditor";

export const metadata: Metadata = { title: "Textos legales" };

export default function AdminLegalPage() {
  return <LegalEditor />;
}
