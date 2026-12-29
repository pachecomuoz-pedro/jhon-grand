import Container from "@mui/material/Container";
import type { Metadata } from "next";
import { AuthPanel } from "@/features/auth/components/AuthPanel";
import { getStoreConfig } from "@/shared/api/config";
import { safeNext } from "@/shared/lib/safeNext";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [store, { next }] = await Promise.all([getStoreConfig(), searchParams]);
  return (
    <Container sx={{ py: { xs: 3, md: 8 } }}>
      <AuthPanel tab="register" next={safeNext(next)} storeName={store.name} slogan={store.slogan} logo={store.logo} approval={store.modules.customerApproval} />
    </Container>
  );
}
