import Container from "@mui/material/Container";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NOINDEX } from "@/shared/seo/site";
import { AccountShell } from "@/features/account/AccountShell";

export const metadata: Metadata = { robots: NOINDEX };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <Container maxWidth={false} sx={{ maxWidth: "1100px !important", py: { xs: 3, md: 5 } }}>
      <AccountShell>{children}</AccountShell>
    </Container>
  );
}
