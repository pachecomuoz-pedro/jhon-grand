import type { Metadata } from "next";
import { LegalPageView } from "@/features/legal/LegalPageView";

export const metadata: Metadata = { title: "Términos y condiciones", alternates: { canonical: "/terminos-y-condiciones" } };

export default function Page() {
  return <LegalPageView slug="terminos-y-condiciones" />;
}
