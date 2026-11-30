import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import type { Metadata } from "next";
import { PaymentView } from "@/features/payments/PaymentView";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Pagar pedido" };

export default async function PayOrderPage({ params }: { params: Promise<{ number: string }> }) {
  const [store, { number }] = await Promise.all([getStoreConfig(), params]);
  return (
    <Container maxWidth={false} sx={{ maxWidth: "1280px !important", py: { xs: 3, md: 5 } }}>
      <Typography variant="h1" sx={{ mb: 3, fontSize: { xs: "1.75rem", md: "2.25rem" } }}>Pagar pedido {number}</Typography>
      <PaymentView number={number} store={store} />
    </Container>
  );
}
