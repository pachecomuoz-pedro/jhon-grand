"use client";

import PersonAddAlt1Rounded from "@mui/icons-material/PersonAddAlt1Rounded";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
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
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { errorMessage } from "@/shared/api/errors";
import { formatDate } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { customersApi } from "./api";
import { NewCustomerDialog } from "./NewCustomerDialog";
import { SEGMENT_CHIP, type CustomerList } from "./types";

const PAGE_SIZE = 20;

const FILTERS: { value: string; label: string; key: keyof CustomerList["summary"] }[] = [
  { value: "all", label: "Todos", key: "total" },
  { value: "new", label: "Nuevos", key: "new" },
  { value: "recurrent", label: "Recurrentes", key: "recurrent" },
  { value: "vip", label: "VIP", key: "vip" },
  { value: "inactive", label: "Inactivos", key: "inactive" },
  { value: "none", label: "Sin compras", key: "none" },
  { value: "abandoned", label: "Carrito abandonado", key: "abandoned" },
];

const ORDERINGS = [
  { value: "-joined", label: "Más recientes" },
  { value: "-total_spent", label: "Más gastaron" },
  { value: "-orders", label: "Más pedidos" },
  { value: "-last_order", label: "Compraron hace poco" },
  { value: "name", label: "Nombre (A-Z)" },
];

/** Clientes: quién compra, cuánto y con qué frecuencia. */
export function CustomersAdmin({ currency }: { currency: string }) {
  const [data, setData] = useState<CustomerList | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [segment, setSegment] = useState("all");
  const [ordering, setOrdering] = useState("-joined");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const { user } = useAuth();
  const canAdd = !!user?.roles?.includes("Administrador");

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(
    (signal?: AbortSignal) =>
      customersApi
        .list({ search: query || undefined, segment: segment === "all" ? undefined : segment, ordering, page }, signal)
        .then((d) => { setData(d); setError(""); })
        .catch((e) => { if (!signal?.aborted) setError(errorMessage(e, "No se pudieron cargar los clientes.")); }),
    [query, segment, ordering, page],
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

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" } }}>
        {FILTERS.filter((f) => ["total", "recurrent", "vip", "abandoned"].includes(f.key)).map((f) => (
          <Card key={f.key} sx={{ p: 2.5, cursor: "pointer", outline: segment === f.value ? 2 : 0, outlineStyle: "solid", outlineColor: "primary.main" }} onClick={() => { setSegment(f.value); setPage(1); }}>
            <Typography variant="body2" color="text.secondary">{f.label}</Typography>
            {data ? <Typography variant="h2">{data.summary[f.key]}</Typography> : <Skeleton width={60} height={44} />}
          </Card>
        ))}
      </Box>

      <Stack direction={{ xs: "column", md: "row" }} gap={2} justifyContent="space-between">
        {canAdd && (
          <Button variant="contained" startIcon={<PersonAddAlt1Rounded />} onClick={() => setAdding(true)} sx={{ alignSelf: { md: "flex-start" }, order: { md: 3 } }}>
            Agregar cliente
          </Button>
        )}
        <TextField
          size="small"
          placeholder="Buscar por nombre, correo o teléfono"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: { sm: 340 } }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchOutlined /></InputAdornment> } }}
        />
        <TextField select size="small" label="Ordenar por" value={ordering} onChange={(e) => { setOrdering(e.target.value); setPage(1); }} sx={{ minWidth: 200 }}>
          {ORDERINGS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
        </TextField>
      </Stack>

      <Stack direction="row" gap={1} flexWrap="wrap">
        {FILTERS.map((f) => (
          <Chip
            key={f.value}
            label={`${f.label}${data ? ` (${data.summary[f.key]})` : ""}`}
            color={segment === f.value ? "primary" : "default"}
            variant={segment === f.value ? "filled" : "outlined"}
            onClick={() => { setSegment(f.value); setPage(1); }}
          />
        ))}
      </Stack>

      {!data && !error && <Skeleton variant="rounded" height={320} />}

      {data && (
        <Card>
          {data.results.length === 0 ? (
            <Typography color="text.secondary" sx={{ p: 3, textAlign: "center" }}>
              {query || segment !== "all" ? "No hay clientes con ese filtro." : "Aún no hay clientes registrados."}
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Cliente</TableCell>
                    <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>Contacto</TableCell>
                    <TableCell align="right">Pedidos</TableCell>
                    <TableCell align="right">Gastado</TableCell>
                    <TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>Última compra</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.results.map((c) => (
                    <TableRow key={c.id} hover>
                      <TableCell>
                        <Link href={`/admin/clientes/${c.id}`} underline="hover" sx={{ fontWeight: 700 }}>{c.name}</Link>
                        <Stack direction="row" gap={0.75} sx={{ mt: 0.5 }} flexWrap="wrap">
                          <Chip size="small" label={c.segment_label} color={SEGMENT_CHIP[c.segment].color} variant="outlined" />
                          {c.abandoned_cart && <Chip size="small" label="Carrito abandonado" color="warning" variant="outlined" />}
                          {!c.is_active && <Chip size="small" label="Desactivado" color="error" variant="outlined" />}
                          {c.credit_days > 0 && <Chip size="small" label={`Crédito ${c.credit_days} d`} color="secondary" variant="outlined" />}
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>
                        <Typography variant="body2">{c.email}</Typography>
                        <Typography variant="body2" color="text.secondary">{c.phone || "Sin teléfono"}</Typography>
                      </TableCell>
                      <TableCell align="right">{c.orders_count}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatMoney(c.total_spent, currency)}</TableCell>
                      <TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>{c.last_order_at ? formatDate(c.last_order_at) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {pages > 1 && (
            <Stack alignItems="center" sx={{ py: 2 }}>
              <Pagination count={pages} page={page} onChange={(_, p) => setPage(p)} />
            </Stack>
          )}
        </Card>
      )}
      <NewCustomerDialog open={adding} onClose={() => setAdding(false)} onCreated={() => { setSegment("all"); setSearch(""); setOrdering("-joined"); setPage(1); void load(); }} />
    </Stack>
  );
}
