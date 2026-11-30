"use client";

import ArrowDownward from "@mui/icons-material/ArrowDownward";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useEffect, useState, type ReactNode } from "react";
import { errorMessage } from "@/shared/api/errors";
import { formatMoney } from "@/shared/lib/money";
import { statsApi } from "./api";
import { dayLabel, SalesChart } from "./SalesChart";
import type { SalesStats } from "./types";

/** Cambio contra el periodo anterior, con flecha y texto (no solo color). */
function Delta({ now, before }: { now: number; before: number }) {
  if (before === 0) return now > 0 ? <Chip size="small" label="Nuevo" color="primary" variant="outlined" /> : null;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return <Typography variant="caption" color="text.secondary">Igual que el periodo anterior</Typography>;
  const up = pct > 0;
  return (
    <Stack direction="row" alignItems="center" gap={0.25} sx={{ color: up ? "success.main" : "error.main" }}>
      {up ? <ArrowUpward sx={{ fontSize: 16 }} /> : <ArrowDownward sx={{ fontSize: 16 }} />}
      <Typography variant="caption" sx={{ fontWeight: 700, color: "inherit" }}>{Math.abs(pct)}%</Typography>
      <Typography variant="caption" color="text.secondary">&nbsp;vs. periodo anterior</Typography>
    </Stack>
  );
}

function Kpi({ label, value, extra }: { label: string; value: ReactNode; extra?: ReactNode }) {
  return (
    <Card sx={{ p: 2.5 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography sx={{ fontSize: "1.75rem", fontWeight: 800, lineHeight: 1.2, mt: 0.5 }}>{value}</Typography>
      <Box sx={{ minHeight: 22, mt: 0.5 }}>{extra}</Box>
    </Card>
  );
}

export function SalesOverview({ currency }: { currency: string }) {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [stats, setStats] = useState<SalesStats | null>(null);
  const [error, setError] = useState("");
  const [table, setTable] = useState(false);

  useEffect(() => {
    setStats(null); setError("");
    statsApi.sales(days).then(setStats).catch((e) => setError(errorMessage(e)));
  }, [days]);

  const money = (v: string | number) => formatMoney(v, currency);

  return (
    <Stack gap={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
        <Typography variant="h3">Ventas</Typography>
        <ToggleButtonGroup size="small" exclusive value={days} onChange={(_, v) => v && setDays(v)} aria-label="Periodo">
          <ToggleButton value={7}>7 días</ToggleButton>
          <ToggleButton value={30}>30 días</ToggleButton>
          <ToggleButton value={90}>90 días</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" } }}>
        {stats ? (
          <>
            <Kpi label="Ventas de hoy" value={money(stats.today.sales)} extra={<Typography variant="caption" color="text.secondary">{stats.today.orders} {stats.today.orders === 1 ? "pedido" : "pedidos"}</Typography>} />
            <Kpi label={`Ventas · ${days} días`} value={money(stats.period.sales)} extra={<Delta now={Number(stats.period.sales)} before={Number(stats.previous.sales)} />} />
            <Kpi label={`Pedidos · ${days} días`} value={stats.period.orders} extra={<Delta now={stats.period.orders} before={stats.previous.orders} />} />
            <Kpi label="Ticket promedio" value={money(stats.period.average_ticket)} />
          </>
        ) : !error && [0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={112} />)}
      </Box>

      {stats && (
        <>
          <Card sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="h4">Ventas por día</Typography>
              <Button size="small" color="inherit" onClick={() => setTable((t) => !t)}>{table ? "Ver gráfica" : "Ver tabla"}</Button>
            </Stack>
            {Number(stats.period.sales) === 0 && <Typography color="text.secondary" sx={{ mb: 1 }}>Aún no hay ventas en este periodo.</Typography>}
            {table ? (
              <Box sx={{ maxHeight: 320, overflowY: "auto" }}>
                <Table size="small" stickyHeader>
                  <TableHead><TableRow><TableCell>Día</TableCell><TableCell align="right">Pedidos</TableCell><TableCell align="right">Ventas</TableCell></TableRow></TableHead>
                  <TableBody>
                    {[...stats.daily].reverse().map((d) => (
                      <TableRow key={d.date}><TableCell>{dayLabel(d.date, true)}</TableCell><TableCell align="right">{d.orders}</TableCell><TableCell align="right">{money(d.sales)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            ) : <SalesChart daily={stats.daily} currency={currency} />}
            <Stack direction="row" gap={4} flexWrap="wrap" sx={{ mt: 2 }}>
              <Typography variant="body2"><Box component="span" color="text.secondary">Cobrado: </Box><b>{money(stats.period.collected)}</b></Typography>
              <Typography variant="body2"><Box component="span" color="text.secondary">Por cobrar: </Box><b>{money(stats.period.to_collect)}</b></Typography>
            </Stack>
          </Card>

          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
            <Card sx={{ p: 3 }}>
              <Typography variant="h4" sx={{ mb: 1 }}>Lo más vendido</Typography>
              {!stats.top_products.length ? <Typography color="text.secondary">Sin ventas en este periodo.</Typography> : (
                <Table size="small">
                  <TableHead><TableRow><TableCell>Producto</TableCell><TableCell align="right">Piezas</TableCell><TableCell align="right">Importe</TableCell></TableRow></TableHead>
                  <TableBody>
                    {stats.top_products.map((p) => (
                      <TableRow key={p.name}><TableCell>{p.name}</TableCell><TableCell align="right">{p.quantity}</TableCell><TableCell align="right">{money(p.revenue)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>

            {stats.low_stock && (
              <Card sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="h4">Por agotarse</Typography>
                  {stats.low_stock.out_of_stock > 0 && <Chip size="small" color="error" label={`${stats.low_stock.out_of_stock} agotadas`} />}
                </Stack>
                {!stats.low_stock.items.length ? <Typography color="text.secondary">Todo con existencias suficientes.</Typography> : (
                  <Stack gap={1}>
                    {stats.low_stock.items.map((v) => (
                      <Stack key={v.id} direction="row" justifyContent="space-between" alignItems="center" gap={2}>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography noWrap component="a" href={`/admin/catalogo/productos/${v.product_id}`} sx={{ fontWeight: 600, color: "inherit", textDecoration: "none", "&:hover": { textDecoration: "underline" } }}>{v.name}</Typography>
                          {v.variant && <Typography variant="caption" color="text.secondary">{v.variant}</Typography>}
                        </Box>
                        <Chip size="small" variant="outlined" color={v.stock === 0 ? "error" : "warning"} label={v.stock === 0 ? "Agotado" : `${v.stock} pzas`} />
                      </Stack>
                    ))}
                  </Stack>
                )}
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>Se avisa con {stats.low_stock.threshold} piezas o menos.</Typography>
              </Card>
            )}
          </Box>
        </>
      )}
    </Stack>
  );
}
