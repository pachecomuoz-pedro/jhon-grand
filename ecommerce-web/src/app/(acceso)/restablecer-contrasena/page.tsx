import Container from "@mui/material/Container";
import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth/components/PasswordRecovery";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ uid?: string; token?: string }> }) {
  const { uid = "", token = "" } = await searchParams;
  return (
    <Container sx={{ py: { xs: 3, md: 8 } }}>
      <ResetPasswordForm uid={uid} token={token} />
    </Container>
  );
}
