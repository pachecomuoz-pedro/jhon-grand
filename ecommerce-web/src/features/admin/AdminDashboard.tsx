"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ORDER_STATUS_LABEL } from "@/features/orders/labels";
import { StatusChip } from "@/features/orders/StatusChip";
import type { OrderListItem } from "@/features/orders/types";
import { errorMessage } from "@/shared/api/errors";
import { formatDate } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { adminOrdersApi } from "./orders/api";
import { SalesOverview } from "./stats/SalesOverview";
import { can } from "./permissions";
import { MONO_STACK } from "@/shared/theme/fontStack";

// Los estados que requieren atención del personal, en orden de flujo.
const WATCH = ["pending", "confirmed", "preparing", "ready", "shipped"] as const;

export function AdminDashboard({ currency }: { currency: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [latest, setLatest] = useState<OrderListItem[]>([]);
  const [error, setError] = useState("");
  const allowed = can(user, "orders");

  useEffect(() => {
    if (!allowed) return;
    Promise.all([
      ...WATCH.map((s) => adminOrdersApi.list({ status: s }).then((d) => [s, d.count] as const)),
      adminOrdersApi.list({ page: 1 }),
    ])
      .then((res) => {
        const last = res[res.length - 1] as Awaited<ReturnType<typeof adminOrdersApi.list>>;
        setCounts(Object.fromEntries(res.slice(0, WATCH.length) as (readonly [string, number])[]));
        setLatest(last.results.slice(0, 6));
      })
      .catch((e) => setError(errorMessage(e)));
  }, [allowed]);

  return (
    <Stack gap={3}>
      <Box>
        <Typography variant="h2">Hola{user?.first_name ? `, ${user.first_name}` : ""}</Typography>
        <Typography color="text.secondary">{allowed ? "Esto es lo que necesita tu atención hoy." : "Elige una sección del menú para empezar."}</Typography>
      </Box>

      {allowed && (
        <>
          <SalesOverview currency={currency} />
          {error && <Alert severity="error">{error}</Alert>}
          <Typography variant="h3">Pedidos por atender</Typography>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(5, 1fr)" } }}>
            {WATCH.map((s) => (
              <Card key={s}>
                <CardActionArea href={`/admin/pedidos?status=${s}`} sx={{ p: 2.5 }}>
                  {counts ? <Typography sx={{ fontSize: "2rem", fontWeight: 800, lineHeight: 1 }}>{counts[s] ?? 0}</Typography> : <Skeleton width={48} height={40} />}
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{ORDER_STATUS_LABEL[s]}</Typography>
                </CardActionArea>
              </Card>
            ))}
          </Box>

          <Card sx={{ p: 3 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="h3">Últimos pedidos</Typography>
              <Button href="/admin/pedidos" color="inherit" sx={{ textDecoration: "underline" }}>Ver todos</Button>
            </Stack>
            {!latest.length ? (
              <Typography color="text.secondary" sx={{ py: 2 }}>{counts ? "Aún no hay pedidos." : "Cargando…"}</Typography>
            ) : (
              <Table size="small">
                <TableBody>
                  {latest.map((o) => (
                    <TableRow key={o.number} hover onClick={() => router.push(`/admin/pedidos/${o.number}`)} sx={{ cursor: "pointer" }}>
                      <TableCell sx={{ fontFamily: MONO_STACK, fontWeight: 700 }}>{o.number}</TableCell>
                      <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>{o.customer_name}</TableCell>
                      <TableCell sx={{ display: { xs: "none", md: "table-cell" } }} >{formatDate(o.created_at)}</TableCell>
                      <TableCell><StatusChip status={o.status} label={o.status_display} /></TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatMoney(o.total, currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </>
      )}
    </Stack>
  );
}
