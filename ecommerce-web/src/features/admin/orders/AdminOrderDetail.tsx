"use client";

import ArrowBack from "@mui/icons-material/ArrowBack";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState, type ReactNode } from "react";
import { formatAddress, mapsUrl } from "@/features/addresses/format";
import { FULFILLMENT_LABEL, PAYMENT_LABEL, SETTLED_VIA_LABEL } from "@/features/orders/labels";
import { OrderItemsCard, OrderTimeline } from "@/features/orders/OrderParts";
import { StatusChip } from "@/features/orders/StatusChip";
import type { OrderDetail } from "@/features/orders/types";
import { errorMessage, errorMessages } from "@/shared/api/errors";
import { ApiError } from "@/shared/api/http";
import type { StoreConfig } from "@/shared/config/store-config";
import { formatDate, formatDay } from "@/shared/lib/date";
import { OrderPayments } from "@/features/admin/payments/OrderPayments";
import { adminOrdersApi } from "./api";
import { PaymentChip } from "./AdminOrdersList";
import { nextActions, type StatusAction } from "./flow";
import { MONO_STACK } from "@/shared/theme/fontStack";

function Info({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box>
      <Typography variant="overline" color="text.secondary">{title}</Typography>
      <Typography component="div" sx={{ fontWeight: 600 }}>{children}</Typography>
    </Box>
  );
}

const Sub = ({ children }: { children: ReactNode }) => (
  <Typography variant="body2" color="text.secondary" component="div" sx={{ fontWeight: 400 }}>{children}</Typography>
);

export function AdminOrderDetail({ number, store }: { number: string; store: StoreConfig }) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [settledVia, setSettledVia] = useState("transfer");
  const [pending, setPending] = useState<StatusAction | "paid" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminOrdersApi.get(number).then(setOrder).catch((e) => setError(e instanceof ApiError && e.status === 404 ? "No existe este pedido." : errorMessage(e)));
  }, [number]);

  function open(action: StatusAction | "paid") {
    setPending(action);
    setNote("");
    setProblems([]);
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      setOrder(pending === "paid" ? await adminOrdersApi.markPaid(number, order?.payment_method === "credit" ? settledVia : undefined) : await adminOrdersApi.setStatus(number, pending.status, note.trim()));
      setPending(null);
    } catch (e) {
      setProblems(errorMessages(e));
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <Alert severity="error" action={<Button href="/admin/pedidos" color="inherit">Pedidos</Button>}>{error}</Alert>;
  if (!order) return <Stack gap={2}><Skeleton variant="rounded" height={80} /><Skeleton variant="rounded" height={320} /></Stack>;

  const cardUnpaid = order.payment_method === "card" && order.payment_status !== "paid";
  // Un pedido con tarjeta sin pagar solo se puede cancelar; Stripe confirma el pago solo.
  const actions = nextActions(order).filter((a) => !cardUnpaid || a.danger);
  const canMarkPaid = order.payment_status === "pending" && order.status !== "cancelled" && order.payment_method !== "card";
  const delivery = order.fulfillment === "delivery";
  const dialogTitle = pending === "paid" ? "¿Marcar como pagado?" : pending ? `${pending.label}` : "";

  return (
    <Stack gap={3}>
      <Box>
        <Button href="/admin/pedidos" startIcon={<ArrowBack />} color="inherit" size="small" sx={{ mb: 1 }}>Pedidos</Button>
        <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" alignItems={{ md: "center" }} gap={2}>
          <Box>
            <Stack direction="row" gap={1.5} alignItems="center" flexWrap="wrap">
              <Typography variant="h2" sx={{ fontFamily: MONO_STACK }}>{order.number}</Typography>
              <StatusChip status={order.status} label={order.status_display} />
              <PaymentChip status={order.payment_status} />
            </Stack>
            <Typography color="text.secondary">{formatDate(order.created_at)}</Typography>
          </Box>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {canMarkPaid && <Button variant="outlined" color="success" onClick={() => open("paid")}>Marcar como pagado</Button>}
            {actions.map((a) => (
              <Button key={a.status} variant={a.danger ? "outlined" : "contained"} color={a.danger ? "error" : "primary"} onClick={() => open(a)}>{a.label}</Button>
            ))}
          </Stack>
        </Stack>
      </Box>

      {problems.length > 0 && <Alert severity="error" onClose={() => setProblems([])}>{problems.join(" ")}</Alert>}
      {order.payment_status === "refunded" && (order.payment_method === "card"
        ? <Alert severity="info">Este pedido se pagó con tarjeta y el dinero ya se reembolsó al cliente.</Alert>
        : <Alert severity="warning">Este pedido estaba pagado y se canceló: recuerda devolver el dinero al cliente.</Alert>)}

      <Box sx={{ display: "grid", gap: 3, alignItems: "start", gridTemplateColumns: { xs: "1fr", lg: "1fr 380px" } }}>
        <Stack gap={3}>
          <OrderItemsCard order={order} currency={store.currency} />
          <OrderTimeline order={order} />
        </Stack>

        <Card sx={{ p: 3 }}>
          <Stack gap={2}>
            <Info title="Cliente">
              {order.customer_name}
              <Sub><Link href={`mailto:${order.customer_email}`}>{order.customer_email}</Link></Sub>
              {order.customer_phone && <Sub><Link href={`tel:${order.customer_phone}`}>{order.customer_phone}</Link></Sub>}
            </Info>
            <Info title="Entrega">
              {FULFILLMENT_LABEL[order.fulfillment]}
              <Sub>
                {delivery ? (
                  <>
                    {order.shipping_address.recipient_name && <>{order.shipping_address.recipient_name} · {order.shipping_address.phone}<br /></>}
                    {formatAddress(order.shipping_address)}
                    {order.shipping_address.references && <><br />Ref.: {order.shipping_address.references}</>}
                {mapsUrl(order.shipping_address) && <><br /><Link href={mapsUrl(order.shipping_address)!} target="_blank" rel="noopener noreferrer">Ver en Google Maps</Link></>}
                  </>
                ) : "El cliente recoge en la tienda."}
              </Sub>
            </Info>
            <Info title="Pago">
              {PAYMENT_LABEL[order.payment_method]}
              <Sub>{order.paid_at ? `Pagado el ${formatDate(order.paid_at)}` : order.payment_method === "cash" ? "Se cobra al entregar" : order.payment_method === "card" ? "Esperando el pago con tarjeta" : order.payment_method === "credit" ? "Crédito pendiente de cobro" : "Esperando la transferencia"}</Sub>
              {order.payment_method === "credit" && order.credit_days && (
                <Sub>Plazo de {order.credit_days} días · vence el {order.credit_due_date ? formatDay(order.credit_due_date) : "—"}{order.credit_settled_via ? ` · liquidado con ${SETTLED_VIA_LABEL[order.credit_settled_via].toLowerCase()}` : ""}</Sub>
              )}
            </Info>
            {order.payment_method === "card" && <OrderPayments number={order.number} currency={store.currency} version={order.payment_status + order.status} />}
            {order.notes && <Info title="Notas del cliente">{order.notes}</Info>}
          </Stack>
        </Card>
      </Box>

      <Dialog open={!!pending} onClose={() => !busy && setPending(null)} fullWidth maxWidth="xs">
        <DialogTitle>{dialogTitle}</DialogTitle>
        <DialogContent>
          {pending === "paid" ? (
            <>
              <Typography color="text.secondary">Confirma que ya recibiste el pago de este pedido.</Typography>
              {order.payment_method === "credit" && (
                <>
                  <Typography color="text.secondary" sx={{ mt: 1 }}>Al marcarlo pagado sale de «Créditos» y pasa a «Pagos» con la etiqueta de crédito.</Typography>
                  <TextField select fullWidth size="small" label="¿Cómo pagó el cliente?" value={settledVia} onChange={(e) => setSettledVia(e.target.value)} sx={{ mt: 2 }}>
                    <MenuItem value="transfer">Transferencia</MenuItem>
                    <MenuItem value="cash">Efectivo</MenuItem>
                    <MenuItem value="other">Otro</MenuItem>
                  </TextField>
                </>
              )}
            </>
          ) : (
            <>
              {pending && pending.danger && <Alert severity="warning" sx={{ mb: 2 }}>Las existencias regresarán al inventario. No se puede deshacer.</Alert>}
              <TextField fullWidth multiline minRows={2} label="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value.slice(0, 255))} helperText={`${note.length}/255 · queda en el historial`} />
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setPending(null)} disabled={busy}>Volver</Button>
          <Button variant="contained" color={pending !== "paid" && pending?.danger ? "error" : "primary"} onClick={confirm} disabled={busy}>{busy ? "Guardando…" : "Confirmar"}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
