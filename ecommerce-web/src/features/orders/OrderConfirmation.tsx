"use client";

import CheckCircleOutline from "@mui/icons-material/CheckCircleOutline";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { track } from "@/shared/analytics/track";
import { useAuth } from "@/features/auth/AuthProvider";
import { ApiError } from "@/shared/api/http";
import { errorMessage } from "@/shared/api/errors";
import type { StoreConfig } from "@/shared/config/store-config";
import { ordersApi } from "./api";
import { OrderInfoCard, OrderItemsCard } from "./OrderParts";
import { StatusChip } from "./StatusChip";
import type { OrderDetail } from "./types";

export function OrderConfirmation({ number, store }: { number: string; store: StoreConfig }) {
  const { status } = useAuth();
  const router = useRouter();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const tracked = useRef(false);
  useEffect(() => {
    if (order && !tracked.current) {
      tracked.current = true;
      track("purchase", { transaction_id: order.number, value: Number(order.total), currency: store.currency });
    }
  }, [order, store.currency]);

  useEffect(() => {
    if (status === "anonymous") router.replace(`/ingresar?next=${encodeURIComponent(`/checkout/exito/${number}`)}`);
    if (status !== "authenticated") return;
    ordersApi
      .get(number)
      .then(setOrder)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? "No encontramos este pedido." : errorMessage(e)));
  }, [status, number, router]);

  if (error) return <Alert severity="error" action={<Button href="/tienda" color="inherit">Ir al inicio</Button>}>{error}</Alert>;
  if (!order) return <Stack gap={2}><Skeleton variant="rounded" height={140} /><Skeleton variant="rounded" height={260} /></Stack>;

  return (
    <Stack gap={3}>
      <Stack alignItems="center" gap={1} sx={{ textAlign: "center", py: 2 }}>
        <CheckCircleOutline sx={{ fontSize: 72, color: "success.main" }} />
        <Typography variant="h1" sx={{ fontSize: { xs: "1.75rem", md: "2.25rem" } }}>¡Gracias por tu compra!</Typography>
        <Typography color="text.secondary">
          Recibimos tu pedido <b>{order.number}</b>. Puedes seguir su estado en <b>Mis pedidos</b>.
        </Typography>
        <StatusChip status={order.status} label={order.status_display} />
      </Stack>

      <Box sx={{ display: "grid", gap: 3, alignItems: "start", gridTemplateColumns: { xs: "1fr", md: "1fr 360px" } }}>
        <OrderItemsCard order={order} currency={store.currency} />
        <OrderInfoCard order={order} store={store} />
      </Box>

      <Stack direction={{ xs: "column", sm: "row" }} gap={2} justifyContent="center">
        <Button href="/productos" variant="contained" size="large">Seguir comprando</Button>
        <Button href="/cuenta/pedidos" variant="outlined" color="inherit" size="large">Ver mis pedidos</Button>
      </Stack>
    </Stack>
  );
}
