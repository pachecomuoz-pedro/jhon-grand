"use client";

import SearchOutlined from "@mui/icons-material/SearchOutlined";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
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
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { alpha } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { errorMessage } from "@/shared/api/errors";
import { StockDialog } from "../catalog/products/StockDialog";
import { inventoryApi } from "./api";
import type { InventoryResponse, InventoryRow, StockLevel } from "./types";

const PAGE_SIZE = 25;

const LEVEL_CHIP: Record<StockLevel, { label: string; color: "default" | "warning" | "error" | "success" } | null> = {
  ok: null,
  low: { label: "Poco stock", color: "warning" },
  out: { label: "Agotado", color: "error" },
  untracked: { label: "Sin control", color: "default" },
};

function Name({ r }: { r: InventoryRow }) {
  return (
    <Box>
      <Typography sx={{ fontWeight: 600 }}>{r.product}</Typography>
      <Typography variant="body2" color="text.secondary">
        {[r.variant, r.sku].filter(Boolean).join(" · ")}
        {!r.is_active && " · Inactivo"}
      </Typography>
    </Box>
  );
}

function StockCell({ r }: { r: InventoryRow }) {
  const chip = LEVEL_CHIP[r.level];
  return (
    <Stack direction="row" gap={1} alignItems="center" justifyContent="flex-end">
      {chip && <Chip size="small" label={chip.label} color={chip.color} variant={r.level === "out" ? "filled" : "outlined"} />}
      <Typography sx={{ fontWeight: 800, minWidth: 28, textAlign: "right" }} color={r.level === "out" ? "error" : r.level === "low" ? "warning.main" : undefined}>
        {r.track_inventory ? r.stock : "—"}
      </Typography>
    </Stack>
  );
}

function Rows({ rows, onAdjust, highlight }: { rows: InventoryRow[]; onAdjust: (r: InventoryRow) => void; highlight?: boolean }) {
  return (
    <TableBody>
      {rows.map((r) => (
        <TableRow key={r.id} hover sx={highlight ? { bgcolor: (t) => alpha(r.level === "out" ? t.palette.error.main : t.palette.warning.main, 0.08) } : undefined}>
          <TableCell><Name r={r} /></TableCell>
          <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>{r.category}</TableCell>
          <TableCell align="right"><StockCell r={r} /></TableCell>
          <TableCell align="right">
            <Button size="small" onClick={() => onAdjust(r)} disabled={!r.track_inventory}>Ajustar</Button>
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  );
}

function Head() {
  return (
    <TableHead>
      <TableRow>
        <TableCell>Producto</TableCell>
        <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>Categoría</TableCell>
        <TableCell align="right">Existencias</TableCell>
        <TableCell align="right" />
      </TableRow>
    </TableHead>
  );
}

/** Inventario: lo más bajo arriba con etiqueta, y debajo TODAS las demás variantes de menor a mayor existencia. */
export function InventoryAdmin() {
  const { user } = useAuth();
  const [data, setData] = useState<InventoryResponse | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(
    (signal?: AbortSignal) =>
      inventoryApi
        .list({ search: query || undefined, level: level === "all" ? undefined : level, page }, signal)
        .then((d) => { setData(d); setError(""); })
        .catch((e) => { if (!signal?.aborted) setError(errorMessage(e, "No se pudo cargar el inventario.")); }),
    [query, level, page],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  const canAdjust = !!user?.roles.some((r) => ["Administrador", "Encargado de catálogo", "Encargado de pedidos"].includes(r));
  const pages = data ? Math.max(1, Math.ceil(data.count / PAGE_SIZE)) : 1;
  const s = data?.summary;
  const adjust = canAdjust ? (r: InventoryRow) => setAdjusting(r) : () => {};

  return (
    <Stack gap={3}>
      {error && <Alert severity="error" action={<Button color="inherit" onClick={() => load()}>Reintentar</Button>}>{error}</Alert>}

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" } }}>
        {[
          { label: "Variantes", value: s?.variants, color: undefined },
          { label: `Poco stock (≤ ${s?.threshold ?? "…"})`, value: s?.low, color: "warning.main" },
          { label: "Agotadas", value: s?.out, color: "error.main" },
        ].map((c) => (
          <Card key={c.label} sx={{ p: 2.5 }}>
            <Typography variant="body2" color="text.secondary">{c.label}</Typography>
            {s ? <Typography variant="h2" sx={{ color: c.color }}>{c.value}</Typography> : <Skeleton width={60} height={44} />}
          </Card>
        ))}
      </Box>

      <Stack direction={{ xs: "column", sm: "row" }} gap={2} justifyContent="space-between">
        <TextField
          size="small"
          placeholder="Buscar por producto, SKU o código de barras"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: { sm: 360 } }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchOutlined /></InputAdornment> } }}
        />
        <ToggleButtonGroup size="small" exclusive value={level} onChange={(_, v) => { if (v) { setLevel(v); setPage(1); } }}>
          <ToggleButton value="all">Todo</ToggleButton>
          <ToggleButton value="low">Poco stock</ToggleButton>
          <ToggleButton value="out">Agotado</ToggleButton>
          <ToggleButton value="ok">Con existencias</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {!data && !error && <Skeleton variant="rounded" height={320} />}

      {data && data.top.length > 0 && (
        <Card>
          <Stack direction="row" gap={1} alignItems="center" sx={{ px: 2, py: 1.5 }}>
            <WarningAmberOutlined color="warning" />
            <Typography variant="h4">Lo que se está acabando</Typography>
            <Typography variant="body2" color="text.secondary">
              {data.top.length < (s ? s.low + s.out : 0) ? `las ${data.top.length} más bajas` : `${data.top.length}`}
            </Typography>
          </Stack>
          <TableContainer>
            <Table size="small"><Head /><Rows rows={data.top} onAdjust={adjust} highlight /></Table>
          </TableContainer>
        </Card>
      )}

      {data && (
        <Card>
          <Typography variant="h4" sx={{ px: 2, py: 1.5 }}>
            {data.top.length > 0 ? "Todas las demás variantes" : "Todas las variantes"}
          </Typography>
          {data.results.length === 0 ? (
            <Typography color="text.secondary" sx={{ p: 3, textAlign: "center" }}>
              {query || level !== "all" ? "No hay resultados con ese filtro." : data.top.length ? "No hay más variantes." : "Aún no hay productos."}
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small"><Head /><Rows rows={data.results} onAdjust={adjust} /></Table>
            </TableContainer>
          )}
          {pages > 1 && (
            <Stack alignItems="center" sx={{ py: 2 }}>
              <Pagination count={pages} page={page} onChange={(_, p) => setPage(p)} />
            </Stack>
          )}
        </Card>
      )}

      <StockDialog
        open={!!adjusting}
        variantId={adjusting?.id ?? null}
        title={adjusting ? [adjusting.product, adjusting.variant].filter(Boolean).join(" · ") : ""}
        stock={adjusting?.stock ?? 0}
        onClose={() => setAdjusting(null)}
        onStock={() => void load()}
      />
    </Stack>
  );
}
