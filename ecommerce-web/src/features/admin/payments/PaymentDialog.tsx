"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState, type ReactNode } from "react";
import { brandName } from "@/features/payments/brand";
import { PaymentStatusChip } from "@/features/payments/PaymentStatusChip";
import type { StaffPayment } from "@/features/payments/types";
import { errorMessages } from "@/shared/api/errors";
import { formatDate } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { adminPaymentsApi } from "./api";

const REASONS = [
  { value: "requested_by_customer", label: "Solicitado por el cliente" },
  { value: "duplicate", label: "Cobro duplicado" },
  { value: "fraudulent", label: "Fraudulento" },
];

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack direction="row" justifyContent="space-between" gap={2}>
      <Typography color="text.secondary">{label}</Typography>
      <Typography component="div" sx={{ fontWeight: 600, textAlign: "right" }}>{children}</Typography>
    </Stack>
  );
}

interface Props {
  payment: StaffPayment | null;
  canRefund: boolean;
  onClose: () => void;
  onChanged: (payment: StaffPayment) => void;
}

/** Detalle de un pago (con su historial de reembolsos) y, para quien puede, el reembolso. */
export function PaymentDialog({ payment, canRefund, onClose, onChanged }: Props) {
  const [refunding, setRefunding] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState(REASONS[0].value);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  useEffect(() => {
    setRefunding(false);
    setProblems([]);
    setNote("");
    setReason(REASONS[0].value);
    setAmount(payment?.refundable_amount ?? "");
  }, [payment?.id]);

  if (!payment) return null;
  const currency = payment.currency;
  const refundable = Number(payment.refundable_amount);
  const value = Number(amount);
  const validAmount = Number.isFinite(value) && value > 0 && value <= refundable;

  async function refund() {
    if (!payment) return;
    setBusy(true);
    setProblems([]);
    try {
      // Si es el monto completo no se manda: el servidor reembolsa todo lo que falte.
      const updated = await adminPaymentsApi.refund(payment.id, { amount: value === refundable ? null : value.toFixed(2), reason, note: note.trim() });
      onChanged(updated);
      setRefunding(false);
    } catch (e) {
      setProblems(errorMessages(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm">
      <DialogTitle>
        <Stack direction="row" gap={1.5} alignItems="center" flexWrap="wrap">
          Pago del pedido <Link href={`/admin/pedidos/${payment.order_number}`}>{payment.order_number}</Link>
          <PaymentStatusChip status={payment.status} label={payment.status_display} />
        </Stack>
      </DialogTitle>
      <DialogContent>
        <Stack gap={1.25} sx={{ pt: 0.5 }}>
          {problems.length > 0 && <Alert severity="error" onClose={() => setProblems([])}>{problems.join(" ")}</Alert>}
          <Row label="Cliente">{payment.customer_name}<Typography variant="body2" color="text.secondary">{payment.customer_email}</Typography></Row>
          <Row label="Monto">{formatMoney(payment.amount, currency)}</Row>
          {Number(payment.refunded_amount) > 0 && <Row label="Reembolsado">{formatMoney(payment.refunded_amount, currency)}</Row>}
          <Row label="Tarjeta">
            {payment.card_last4 ? `${brandName(payment.card_brand)} •••• ${payment.card_last4}` : "—"}
            {payment.card_exp_month && payment.card_exp_year ? <Typography variant="body2" color="text.secondary">Vence {String(payment.card_exp_month).padStart(2, "0")}/{payment.card_exp_year}</Typography> : null}
          </Row>
          <Row label="Creado">{formatDate(payment.created_at)}</Row>
          {payment.paid_at && <Row label="Pagado">{formatDate(payment.paid_at)}</Row>}
          {payment.failure_message && <Alert severity="warning">Rechazo: {payment.failure_message}{payment.failure_code ? ` (${payment.failure_code})` : ""}</Alert>}
          {payment.receipt_url && <Row label="Recibo"><Link href={payment.receipt_url} target="_blank" rel="noopener noreferrer">Ver recibo de Stripe</Link></Row>}
          <Row label="ID en Stripe"><Box component="span" sx={{ fontFamily: "monospace", fontSize: 13 }}>{payment.stripe_payment_intent_id}</Box></Row>

          {payment.refunds.length > 0 && (
            <>
              <Divider />
              <Typography variant="h4">Reembolsos</Typography>
              {payment.refunds.map((r) => (
                <Box key={r.id}>
                  <Stack direction="row" justifyContent="space-between"><b>{formatMoney(r.amount, currency)}</b><span>{formatDate(r.created_at)}</span></Stack>
                  <Typography variant="body2" color="text.secondary">
                    {[r.reason_display, r.created_by_name, r.note].filter(Boolean).join(" · ")}
                  </Typography>
                </Box>
              ))}
            </>
          )}

          {refunding && (
            <>
              <Divider />
              <Typography variant="h4">Reembolsar</Typography>
              <TextField
                label="Monto" type="number" size="small" value={amount} onChange={(e) => setAmount(e.target.value)}
                error={!!amount && !validAmount} helperText={`Máximo ${formatMoney(refundable, currency)}`}
                slotProps={{ htmlInput: { min: 0.01, max: refundable, step: 0.01 } }}
              />
              <TextField select label="Motivo" size="small" value={reason} onChange={(e) => setReason(e.target.value)}>
                {REASONS.map((r) => <MenuItem key={r.value} value={r.value}>{r.label}</MenuItem>)}
              </TextField>
              <TextField label="Nota (opcional)" size="small" value={note} onChange={(e) => setNote(e.target.value.slice(0, 255))} />
              <Alert severity="warning">El dinero regresa a la tarjeta del cliente y no se puede deshacer.</Alert>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        {refunding ? (
          <>
            <Button color="inherit" onClick={() => setRefunding(false)} disabled={busy}>Volver</Button>
            <Button variant="contained" color="error" onClick={refund} disabled={busy || !validAmount}>{busy ? "Reembolsando…" : "Reembolsar"}</Button>
          </>
        ) : (
          <>
            {canRefund && refundable > 0 && <Button color="error" variant="outlined" onClick={() => setRefunding(true)}>Reembolsar</Button>}
            <Button onClick={onClose}>Cerrar</Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
