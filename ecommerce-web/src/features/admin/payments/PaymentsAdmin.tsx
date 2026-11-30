"use client";

import Refresh from "@mui/icons-material/Refresh";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import IconButton from "@mui/material/IconButton";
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
import { useEffect, useState } from "react";
import { can } from "@/features/admin/permissions";
import { useAuth } from "@/features/auth/AuthProvider";
import { brandName } from "@/features/payments/brand";
import { PaymentStatusChip } from "@/features/payments/PaymentStatusChip";
import type { StaffPayment } from "@/features/payments/types";
import { errorMessage } from "@/shared/api/errors";
import type { Paginated } from "@/shared/api/types";
import { formatDate } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { EmptyState } from "@/shared/ui/EmptyState";
import { adminPaymentsApi } from "./api";
import { PaymentDialog } from "./PaymentDialog";

const PAGE_SIZE = 20;
const STATUSES = [
  { value: "", label: "Todos" },
  { value: "succeeded", label: "Pagados" },
  { value: "partially_refunded", label: "Reembolso parcial" },
  { value: "refunded", label: "Reembolsados" },
  { value: "failed", label: "Rechazados" },
  { value: "requires_payment_method", label: "Sin completar" },
  { value: "processing", label: "Procesando" },
  { value: "canceled", label: "Cancelados" },
];

/** Historial de pagos con tarjeta de todos los clientes. */
export function PaymentsAdmin({ currency }: { currency: string }) {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<Paginated<StaffPayment> | null>(null);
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
      .list({ status, search, page })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => { cancelled = true; };
  }, [status, search, page, attempt]);

  const pages = data ? Math.ceil(data.count / PAGE_SIZE) : 0;

  function changed(updated: StaffPayment) {
    setOpen(updated);
    setData((d) => d && { ...d, results: d.results.map((p) => (p.id === updated.id ? updated : p)) });
  }

  return (
    <Stack gap={2.5}>
      <Stack direction={{ xs: "column", md: "row" }} gap={1.5} alignItems={{ md: "center" }}>
        <TextField size="small" label="Buscar" placeholder="Pedido, cliente, correo o últimos 4" value={text} onChange={(e) => setText(e.target.value)} sx={{ flex: 1, maxWidth: { md: 380 } }} />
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
        <EmptyState title="Sin pagos" text="Aún no hay pagos con tarjeta con estos filtros." />
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">{data.count} {data.count === 1 ? "pago" : "pagos"}</Typography>
          <Card>
            <TableContainer>
              <Table sx={{ minWidth: 820 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Fecha</TableCell><TableCell>Pedido</TableCell><TableCell>Cliente</TableCell>
                    <TableCell>Tarjeta</TableCell><TableCell>Estado</TableCell><TableCell align="right">Monto</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.results.map((p) => (
                    <TableRow key={p.id} hover onClick={() => setOpen(p)} sx={{ cursor: "pointer" }}>
                      <TableCell>{formatDate(p.created_at)}</TableCell>
                      <TableCell>
                        <Link href={`/admin/pedidos/${p.order_number}`} onClick={(e) => e.stopPropagation()} sx={{ fontWeight: 700 }}>{p.order_number}</Link>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ fontWeight: 600 }}>{p.customer_name}</Box>
                        <Typography variant="caption" color="text.secondary">{p.customer_email}</Typography>
                      </TableCell>
                      <TableCell>{p.card_last4 ? `${brandName(p.card_brand)} •••• ${p.card_last4}` : "—"}</TableCell>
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
