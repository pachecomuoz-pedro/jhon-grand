import type { Metadata } from "next";
import { LegalPageView } from "@/features/legal/LegalPageView";
import { getLegalPage } from "@/features/legal/server";
import { NOINDEX } from "@/shared/seo/site";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getLegalPage("terminos-y-condiciones");
  // Mientras sea plantilla (sin el texto del cliente) no debe aparecer en Google.
  return { title: "Términos y condiciones", alternates: { canonical: "/terminos-y-condiciones" }, ...(page?.is_template ? { robots: NOINDEX } : {}) };
}

export default function Page() {
  return <LegalPageView slug="terminos-y-condiciones" />;
}
