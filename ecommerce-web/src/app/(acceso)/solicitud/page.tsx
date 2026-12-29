import type { Metadata } from "next";
import { AccountApplication } from "@/features/auth/components/AccountApplication";

export const metadata: Metadata = { title: "Mi solicitud" };

export default function ApplicationPage() {
  return <AccountApplication />;
}
