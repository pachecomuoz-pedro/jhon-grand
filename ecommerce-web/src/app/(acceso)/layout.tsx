import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NOINDEX } from "@/shared/seo/site";
import { StoreFrame } from "@/features/store-shell/StoreFrame";

export const metadata: Metadata = { robots: NOINDEX };

/** Ingreso y registro: mismo marco que la tienda, pero accesibles en modo mantenimiento. */
export default function AccessLayout({ children }: { children: ReactNode }) {
  return <StoreFrame blockOnMaintenance={false}>{children}</StoreFrame>;
}
