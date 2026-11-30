import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import type { Metadata } from "next";
import { NOINDEX } from "@/shared/seo/site";
import { CheckoutView } from "@/features/checkout/CheckoutView";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Finalizar compra", robots: NOINDEX };

export default async function CheckoutPage() {
  const store = await getStoreConfig();
  return (
    <Container maxWidth={false} sx={{ maxWidth: "1280px !important", py: { xs: 3, md: 5 } }}>
      <Typography variant="h1" sx={{ mb: 3, fontSize: { xs: "1.75rem", md: "2.25rem" } }}>Finalizar compra</Typography>
      <CheckoutView store={store} />
    </Container>
  );
}
