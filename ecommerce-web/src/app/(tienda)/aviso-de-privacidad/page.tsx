import type { Metadata } from "next";
import { LegalPageView } from "@/features/legal/LegalPageView";

export const metadata: Metadata = { title: "Aviso de privacidad", alternates: { canonical: "/aviso-de-privacidad" } };

export default function Page() {
  return <LegalPageView slug="aviso-de-privacidad" />;
}
