import type { Metadata } from "next";
import { VerifyEmail } from "@/features/auth/components/VerifyEmail";

export const metadata: Metadata = { title: "Confirmar correo" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return <VerifyEmail token={token} />;
}
