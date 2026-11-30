import type { ReactNode } from "react";
import { StoreFrame } from "@/features/store-shell/StoreFrame";

export default function StoreLayout({ children }: { children: ReactNode }) {
  return <StoreFrame>{children}</StoreFrame>;
}
