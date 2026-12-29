"use client";

import SearchOutlined from "@mui/icons-material/SearchOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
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
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import { formatDate } from "@/shared/lib/date";
import { applicationsApi, type ApplicationList, type ApplicationRow, type AppStatus } from "./api";
import { ApplicationDialog } from "./ApplicationDialog";

const FILTERS: { value: AppStatus; label: string }[] = [
  { value: "pending", label: "Pendientes" },
  { value: "approved", label: "Aprobadas" },
  { value: "rejected", label: "Rechazadas" },
];
export const STATUS_CHIP: Record<AppStatus, { label: string; color: "warning" | "success" | "error" }> = {
  pending: { label: "Pendiente", color: "warning" },
  approved: { label: "Aprobada", color: "success" },
  rejected: { label: "Rechazada", color: "error" },
};
const PAGE_SIZE = 20;

/** Solicitudes de alta de clientes: revisar documentos, aprobar o rechazar. */
export function ApplicationsAdmin() {
  const [data, setData] = useState<ApplicationList | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<AppStatus>("pending");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<ApplicationRow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(
    (signal?: AbortSignal) =>
      applicationsApi.list({ status, search: query || undefined, page }, signal)
        .then((d) => { setData(d); setError(""); })
        .catch((e) => { if (!signal?.aborted) setError(errorMessage(e, "No se pudieron cargar las solicitudes.")); }),
    [status, query, page],
  );
  useEffect(() => {
    const ctrl = new AbortController();
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.count / PAGE_SIZE)) : 1;

  return (
    <Stack gap={3}>
      {error && <Alert severity="error" action={<Button color="inherit" onClick={() => load()}>Reintentar</Button>}>{error}</Alert>}
      <Stack direction={{ xs: "column", md: "row" }} gap={2} justifyContent="space-between">
        <Stack direction="row" gap={1} flexWrap="wrap">
          {FILTERS.map((f) => (
            <Chip
              key={f.value} label={`${f.label}${data ? ` (${data.counts[f.value]})` : ""}`}
              color={status === f.value ? "primary" : "default"} variant={status === f.value ? "filled" : "outlined"}
              onClick={() => { setStatus(f.value); setPage(1); }}
            />
          ))}
        </Stack>
        <TextField
          size="small" placeholder="Buscar por razón social, RFC, nombre o correo" value={search} onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: { sm: 360 } }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchOutlined /></InputAdornment> } }}
        />
      </Stack>

      {!data && !error && <Skeleton variant="rounded" height={280} />}
      {data && (
        <Card>
          {data.results.length === 0 ? (
            <Typography color="text.secondary" sx={{ p: 3, textAlign: "center" }}>No hay solicitudes {FILTERS.find((f) => f.value === status)?.label.toLowerCase()}.</Typography>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Negocio</TableCell>
                    <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>Contacto</TableCell>
                    <TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>Enviada</TableCell>
                    <TableCell>Estado</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.results.map((r) => (
                    <TableRow key={r.id} hover>
                      <TableCell>
                        <Typography sx={{ fontWeight: 700 }}>{r.business_name || r.name}</Typography>
                        <Typography variant="body2" color="text.secondary">{r.tax_id} · {r.establishment_type}</Typography>
                      </TableCell>
                      <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>
                        <Typography variant="body2">{r.name}</Typography>
                        <Typography variant="body2" color="text.secondary">{r.email} · {r.phone}</Typography>
                      </TableCell>
                      <TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>{r.submitted_at ? formatDate(r.submitted_at) : "—"}</TableCell>
                      <TableCell><Chip size="small" label={STATUS_CHIP[r.status].label} color={STATUS_CHIP[r.status].color} variant="outlined" /></TableCell>
                      <TableCell align="right"><Button size="small" variant="contained" onClick={() => setOpen(r)}>Revisar</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {pages > 1 && <Stack alignItems="center" sx={{ py: 2 }}><Pagination count={pages} page={page} onChange={(_, p) => setPage(p)} /></Stack>}
        </Card>
      )}
      {open && <ApplicationDialog id={open.id} onClose={() => setOpen(null)} onChanged={() => void load()} />}
    </Stack>
  );
}
