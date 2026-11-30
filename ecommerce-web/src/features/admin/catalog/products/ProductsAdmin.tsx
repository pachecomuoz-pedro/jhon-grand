"use client";

import AddIcon from "@mui/icons-material/Add";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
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
import { errorMessage } from "@/shared/api/errors";
import type { Paginated } from "@/shared/api/types";
import { formatMoney } from "@/shared/lib/money";
import { EmptyState } from "@/shared/ui/EmptyState";
import { catalogApi } from "../api";
import type { AdminProduct } from "../types";
import { useCategories } from "../useCategories";

const PAGE_SIZE = 20;

function priceRange(p: AdminProduct, currency: string) {
  const prices = p.variants.filter((v) => v.is_active).map((v) => Number(v.price));
  if (!prices.length) return "—";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatMoney(min, currency) : `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`;
}

function StockCell({ p }: { p: AdminProduct }) {
  const tracked = p.variants.filter((v) => v.track_inventory);
  if (!tracked.length) return <>Sin control</>;
  const total = tracked.reduce((n, v) => n + v.stock, 0);
  return total === 0 ? <Chip size="small" color="error" variant="outlined" label="Agotado" /> : <>{total}</>;
}

export function ProductsAdmin({ currency }: { currency: string }) {
  const router = useRouter();
  const { categories, labels } = useCategories();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [active, setActive] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<AdminProduct> | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setTimeout(() => { setSearch(text.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    let cancelled = false;
    setError("");
    catalogApi
      .products({ search, category, is_active: active, page })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => { cancelled = true; };
  }, [search, category, active, page]);

  const pages = data ? Math.ceil(data.count / PAGE_SIZE) : 0;

  return (
    <Stack gap={2.5}>
      <Stack direction={{ xs: "column", md: "row" }} gap={1.5} alignItems={{ md: "center" }}>
        <TextField size="small" label="Buscar" placeholder="Nombre o SKU" value={text} onChange={(e) => setText(e.target.value)} sx={{ flex: 1, maxWidth: { md: 320 } }} />
        <TextField select size="small" label="Categoría" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} sx={{ minWidth: 200 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">Todas</MenuItem>
          {(categories ?? []).map((c) => <MenuItem key={c.id} value={String(c.id)}>{labels.get(c.id)}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Estado" value={active} onChange={(e) => { setActive(e.target.value); setPage(1); }} sx={{ minWidth: 140 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">Todos</MenuItem>
          <MenuItem value="true">Activos</MenuItem>
          <MenuItem value="false">Inactivos</MenuItem>
        </TextField>
        <Box sx={{ flex: 1 }} />
        <Button href="/admin/catalogo/productos/nuevo" startIcon={<AddIcon />} variant="contained">Nuevo producto</Button>
      </Stack>

      {error ? (
        <Alert severity="error">{error}</Alert>
      ) : !data ? (
        <Skeleton variant="rounded" height={360} />
      ) : !data.count ? (
        <EmptyState title="Sin productos" text="No hay productos con estos filtros." actionHref="/admin/catalogo/productos/nuevo" actionLabel="Crear producto" />
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">{data.count} {data.count === 1 ? "producto" : "productos"}</Typography>
          <Card>
            <TableContainer>
              <Table sx={{ minWidth: 820 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Producto</TableCell><TableCell>Categoría</TableCell><TableCell>Variantes</TableCell>
                    <TableCell>Precio</TableCell><TableCell>Existencias</TableCell><TableCell>Estado</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.results.map((p) => (
                    <TableRow key={p.id} hover onClick={() => router.push(`/admin/catalogo/productos/${p.id}`)} sx={{ cursor: "pointer" }}>
                      <TableCell>
                        <Stack direction="row" gap={1.5} alignItems="center">
                          <Avatar variant="rounded" src={p.images[0]?.image} sx={{ width: 44, height: 44 }}>{p.name.charAt(0).toUpperCase()}</Avatar>
                          <Box>
                            <Typography sx={{ fontWeight: 700 }}>{p.name}</Typography>
                            {p.brand && <Typography variant="caption" color="text.secondary">{p.brand}</Typography>}
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell>{labels.get(p.category) ?? "—"}</TableCell>
                      <TableCell>{p.variants.length}</TableCell>
                      <TableCell>{priceRange(p, currency)}</TableCell>
                      <TableCell><StockCell p={p} /></TableCell>
                      <TableCell>
                        <Stack direction="row" gap={0.5}>
                          <Chip size="small" label={p.is_active ? "Activo" : "Inactivo"} color={p.is_active ? "success" : "default"} variant={p.is_active ? "filled" : "outlined"} />
                          {p.is_featured && <Chip size="small" label="Destacado" color="secondary" />}
                        </Stack>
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
    </Stack>
  );
}
