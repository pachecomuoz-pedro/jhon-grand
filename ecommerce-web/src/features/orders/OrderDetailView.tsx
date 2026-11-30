"use client";

import ArrowBack from "@mui/icons-material/ArrowBack";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorMessages, errorMessage } from "@/shared/api/errors";
import { ApiError } from "@/shared/api/http";
import type { StoreConfig } from "@/shared/config/store-config";
import { formatDate } from "@/shared/lib/date";
import { ordersApi } from "./api";
import { OrderInfoCard, OrderItemsCard, OrderTimeline } from "./OrderParts";
import { StatusChip } from "./StatusChip";
import type { OrderDetail } from "./types";
import { MONO_STACK } from "@/shared/theme/fontStack";

export function OrderDetailView({ number, store }: { number: string; store: StoreConfig }) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string[]>([]);

  useEffect(() => {
    ordersApi.get(number).then(setOrder).catch((e) => setError(e instanceof ApiError && e.status === 404 ? "No encontramos este pedido." : errorMessage(e)));
  }, [number]);

  async function cancel() {
    setBusy(true);
    setCancelError([]);
    try {
      setOrder(await ordersApi.cancel(number));
      setConfirm(false);
    } catch (e) {
      setCancelError(errorMessages(e));
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <Alert severity="error" action={<Button href="/cuenta/pedidos" color="inherit">Mis pedidos</Button>}>{error}</Alert>;
  if (!order) return <Stack gap={2}><Skeleton variant="rounded" height={80} /><Skeleton variant="rounded" height={280} /></Stack>;

  return (
    <Stack gap={3}>
      <Box>
        <Button href="/cuenta/pedidos" startIcon={<ArrowBack />} color="inherit" size="small" sx={{ mb: 1 }}>Mis pedidos</Button>
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} gap={1.5}>
          <Box>
            <Stack direction="row" gap={1.5} alignItems="center">
              <Typography variant="h2" sx={{ fontFamily: MONO_STACK }}>{order.number}</Typography>
              <StatusChip status={order.status} label={order.status_display} />
            </Stack>
            <Typography color="text.secondary">{formatDate(order.created_at)}</Typography>
          </Box>
          <Stack direction="row" gap={1}>
            {order.payment_method === "card" && order.payment_status === "pending" && order.status === "pending" && (
              <Button variant="contained" href={`/checkout/pago/${order.number}`}>Pagar ahora</Button>
            )}
            {order.can_cancel && <Button color="error" variant="outlined" onClick={() => setConfirm(true)}>Cancelar pedido</Button>}
          </Stack>
        </Stack>
      </Box>

      {cancelError.length > 0 && <Alert severity="error">{cancelError.join(" ")}</Alert>}

      <Box sx={{ display: "grid", gap: 3, alignItems: "start", gridTemplateColumns: { xs: "1fr", md: "1fr 360px" } }}>
        <Stack gap={3}>
          <OrderItemsCard order={order} currency={store.currency} />
          <OrderTimeline order={order} />
        </Stack>
        <OrderInfoCard order={order} store={store} />
      </Box>

      <Dialog open={confirm} onClose={() => !busy && setConfirm(false)}>
        <DialogTitle>¿Cancelar el pedido {order.number}?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">Los productos regresarán al inventario. Esta acción no se puede deshacer.</Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setConfirm(false)} disabled={busy}>Conservar pedido</Button>
          <Button color="error" variant="contained" onClick={cancel} disabled={busy}>{busy ? "Cancelando…" : "Sí, cancelar"}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
