import Container from "@mui/material/Container";
import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/features/auth/components/PasswordRecovery";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function ForgotPasswordPage() {
  return (
    <Container sx={{ py: { xs: 3, md: 8 } }}>
      <ForgotPasswordForm />
    </Container>
  );
}
