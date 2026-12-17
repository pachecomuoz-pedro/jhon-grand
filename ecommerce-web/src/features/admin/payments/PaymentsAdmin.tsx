"use client";

import Refresh from "@mui/icons-material/Refresh";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import IconButton from "@mui/material/IconButton";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Pagination from "@mui/material/Pagination";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { can } from "@/features/admin/permissions";
import { useAuth } from "@/features/auth/AuthProvider";
import { PaymentStatusChip } from "@/features/payments/PaymentStatusChip";
import type { LedgerRow, StaffPayment } from "@/features/payments/types";
import { errorMessage } from "@/shared/api/errors";
import type { Paginated } from "@/shared/api/types";
import { formatDate } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { EmptyState } from "@/shared/ui/EmptyState";
import { adminPaymentsApi } from "./api";
import { PaymentDialog } from "./PaymentDialog";

const PAGE_SIZE = 20;
const METHODS = [
  { value: "", label: "Todos" },
  { value: "card", label: "Tarjeta" },
  { value: "transfer", label: "Transferencia" },
  { value: "cash", label: "Efectivo" },
  { value: "credit", label: "Crédito" },
];

const STATUSES = [
  { value: "", label: "Todos" },
  { value: "succeeded", label: "Pagados" },
  { value: "pending", label: "Pendientes de pago" },
  { value: "partially_refunded", label: "Reembolso parcial" },
  { value: "refunded", label: "Reembolsados" },
  { value: "failed", label: "Rechazados" },
  { value: "requires_payment_method", label: "Sin completar" },
  { value: "processing", label: "Procesando" },
  { value: "canceled", label: "Cancelados" },
];

/** Pagos de todos los clientes: tarjeta, transferencia y efectivo, con su tipo de pago y su pedido. */
export function PaymentsAdmin({ currency }: { currency: string }) {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const router = useRouter();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<Paginated<LedgerRow> | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<StaffPayment | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(text.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    let cancelled = false;
    setError("");
    adminPaymentsApi
      .ledger({ status, method, search, page })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => { cancelled = true; };
  }, [status, method, search, page, attempt]);

  const pages = data ? Math.ceil(data.count / PAGE_SIZE) : 0;

  function changed(updated: StaffPayment) {
    setOpen(updated);
    // Recarga: el reembolso cambia el estado y el monto de la fila.
    setAttempt((n) => n + 1);
  }

  return (
    <Stack gap={2.5}>
      <Stack direction={{ xs: "column", md: "row" }} gap={1.5} alignItems={{ md: "center" }}>
        <TextField size="small" label="Buscar" placeholder="Pedido, cliente, correo o últimos 4 de la tarjeta" value={text} onChange={(e) => setText(e.target.value)} sx={{ flex: 1, maxWidth: { md: 380 } }} />
        <TextField select size="small" label="Tipo de pago" value={method} onChange={(e) => { setMethod(e.target.value); setPage(1); }} sx={{ minWidth: 170 }}>
          {METHODS.map((m) => <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Estado" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} sx={{ minWidth: 190 }}>
          {STATUSES.map((s) => <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>)}
        </TextField>
        <IconButton onClick={() => setAttempt((n) => n + 1)} aria-label="Actualizar" sx={{ alignSelf: { xs: "flex-start", md: "center" } }}><Refresh /></IconButton>
      </Stack>

      {error ? (
        <Alert severity="error">{error}</Alert>
      ) : !data ? (
        <Skeleton variant="rounded" height={360} />
      ) : !data.count ? (
        <EmptyState title="Sin pagos" text="Aún no hay pagos con estos filtros." />
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">{data.count} {data.count === 1 ? "pago" : "pagos"}</Typography>
          <Card>
            <TableContainer>
              <Table sx={{ minWidth: 940 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Fecha</TableCell><TableCell>Pedido</TableCell><TableCell>Tipo de pago</TableCell>
                    <TableCell>Cliente</TableCell><TableCell>Estado</TableCell><TableCell align="right">Monto</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.results.map((p) => (
                    <TableRow
                      key={p.key} hover sx={{ cursor: "pointer" }}
                      onClick={() => (p.payment ? setOpen(p.payment) : router.push(`/admin/pedidos/${p.order_number}`))}
                    >
                      <TableCell>{formatDate(p.created_at)}</TableCell>
                      <TableCell>
                        <Link href={`/admin/pedidos/${p.order_number}`} onClick={(e) => e.stopPropagation()} sx={{ fontWeight: 700 }}>{p.order_number}</Link>
                      </TableCell>
                      <TableCell>
                        <Chip size="small" variant={p.method === "credit" ? "filled" : "outlined"} color={p.method === "credit" ? "secondary" : "default"} label={p.method_display} />
                        {p.detail && <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>{p.detail}</Typography>}
                      </TableCell>
                      <TableCell>
                        <Box sx={{ fontWeight: 600 }}>{p.customer_name}</Box>
                        <Typography variant="caption" color="text.secondary">{p.customer_email}</Typography>
                      </TableCell>
                      <TableCell><PaymentStatusChip status={p.status} label={p.status_display} /></TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>
                        {formatMoney(p.amount, p.currency || currency)}
                        {Number(p.refunded_amount) > 0 && <Typography variant="caption" color="text.secondary" display="block">−{formatMoney(p.refunded_amount, p.currency || currency)}</Typography>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
          {pages > 1 && <Pagination count={pages} page={page} onChange={(_, p) => setPage(p)} color="primary" sx={{ display: "flex", justifyContent: "center" }} />}
        </>
      )}

      <PaymentDialog payment={open} canRefund={can(user, "settings")} onClose={() => setOpen(null)} onChanged={changed} />
    </Stack>
  );
}
