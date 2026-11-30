import Container from "@mui/material/Container";
import type { Metadata } from "next";
import { OrderConfirmation } from "@/features/orders/OrderConfirmation";
import { getStoreConfig } from "@/shared/api/config";

export const metadata: Metadata = { title: "Pedido confirmado" };

export default async function OrderSuccessPage({ params }: { params: Promise<{ number: string }> }) {
  const [store, { number }] = await Promise.all([getStoreConfig(), params]);
  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}>
      <OrderConfirmation number={number} store={store} />
    </Container>
  );
}
