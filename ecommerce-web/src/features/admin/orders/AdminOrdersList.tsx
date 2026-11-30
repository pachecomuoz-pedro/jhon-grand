"use client";

import Refresh from "@mui/icons-material/Refresh";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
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
import Link from "@mui/material/Link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FULFILLMENT_LABEL, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/features/orders/labels";
import { StatusChip } from "@/features/orders/StatusChip";
import type { OrderListItem } from "@/features/orders/types";
import { errorMessage } from "@/shared/api/errors";
import type { Paginated } from "@/shared/api/types";
import { formatDate } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { EmptyState } from "@/shared/ui/EmptyState";
import { adminOrdersApi } from "./api";
import { MONO_STACK } from "@/shared/theme/fontStack";

const PAGE_SIZE = 20;
const ALL = { value: "", label: "Todos" };

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <TextField select size="small" label={label} value={value} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: 160 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
      {[ALL, ...options].map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
    </TextField>
  );
}

export function PaymentChip({ status }: { status: OrderListItem["payment_status"] }) {
  const color = status === "paid" ? "success" : status === "refunded" ? "error" : "warning";
  return <Chip size="small" variant="outlined" color={color} label={PAYMENT_STATUS_LABEL[status]} />;
}

export function AdminOrdersList({ currency, initialStatus = "" }: { currency: string; initialStatus?: string }) {
  const router = useRouter();
  const [filters, setFilters] = useState({ status: initialStatus, payment_status: "", fulfillment: "", search: "" });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<Paginated<OrderListItem> | null>(null);
  const [error, setError] = useState("");

  // La búsqueda por texto espera a que se deje de escribir.
  useEffect(() => {
    const t = setTimeout(() => { setSearch(filters.search.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [filters.search]);

  useEffect(() => {
    let cancelled = false;
    setError("");
    adminOrdersApi
      .list({ status: filters.status, payment_status: filters.payment_status, fulfillment: filters.fulfillment, search, page })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => { cancelled = true; };
  }, [filters.status, filters.payment_status, filters.fulfillment, search, page, attempt]);

  const change = (key: "status" | "payment_status" | "fulfillment") => (v: string) => { setFilters((f) => ({ ...f, [key]: v })); setPage(1); };
  const pages = data ? Math.ceil(data.count / PAGE_SIZE) : 0;

  return (
    <Stack gap={2.5}>
      <Stack direction={{ xs: "column", md: "row" }} gap={1.5} alignItems={{ md: "center" }}>
        <TextField size="small" label="Buscar" placeholder="Número, nombre o correo" value={filters.search} onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))} sx={{ flex: 1, maxWidth: { md: 360 } }} />
        <Select label="Estado" value={filters.status} onChange={change("status")} options={Object.entries(ORDER_STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
        <Select label="Pago" value={filters.payment_status} onChange={change("payment_status")} options={[{ value: "pending", label: "Pendiente" }, { value: "paid", label: "Pagado" }, { value: "refunded", label: "Reembolsado" }]} />
        <Select label="Entrega" value={filters.fulfillment} onChange={change("fulfillment")} options={[{ value: "delivery", label: FULFILLMENT_LABEL.delivery }, { value: "pickup", label: FULFILLMENT_LABEL.pickup }]} />
        <IconButton onClick={() => setAttempt((n) => n + 1)} aria-label="Actualizar" sx={{ alignSelf: { xs: "flex-start", md: "center" } }}><Refresh /></IconButton>
      </Stack>

      {error ? (
        <Alert severity="error">{error}</Alert>
      ) : !data ? (
        <Skeleton variant="rounded" height={360} />
      ) : !data.count ? (
        <EmptyState title="Sin pedidos" text="No hay pedidos con estos filtros." />
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">{data.count} {data.count === 1 ? "pedido" : "pedidos"}</Typography>
          <Card>
            <TableContainer>
              <Table size="medium" sx={{ minWidth: 760 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Pedido</TableCell><TableCell>Cliente</TableCell><TableCell>Entrega</TableCell>
                    <TableCell>Pago</TableCell><TableCell>Estado</TableCell><TableCell align="right">Total</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.results.map((o) => (
                    <TableRow key={o.number} hover onClick={() => router.push(`/admin/pedidos/${o.number}`)} sx={{ cursor: "pointer" }}>
                      <TableCell>
                        <Link href={`/admin/pedidos/${o.number}`} onClick={(e) => e.stopPropagation()} sx={{ fontFamily: MONO_STACK, fontWeight: 700 }}>{o.number}</Link>
                        <Typography variant="caption" color="text.secondary" display="block">{formatDate(o.created_at)}</Typography>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ fontWeight: 600 }}>{o.customer_name}</Box>
                        <Typography variant="caption" color="text.secondary">{o.customer_email}</Typography>
                      </TableCell>
                      <TableCell>{FULFILLMENT_LABEL[o.fulfillment]}</TableCell>
                      <TableCell><PaymentChip status={o.payment_status} /></TableCell>
                      <TableCell><StatusChip status={o.status} label={o.status_display} /></TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatMoney(o.total, currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
          {pages > 1 && <Pagination count={pages} page={page} onChange={(_, p) => setPage(p)} color="primary" sx={{ display: "flex", justifyContent: "center" }} />}
        </>
      )}
    </Stack>
  );
}
