"use client";

import ArrowBack from "@mui/icons-material/ArrowBack";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import { formatDate } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { useAuth } from "@/features/auth/AuthProvider";
import { customersApi } from "./api";
import { CreditSelect } from "./CreditSelect";
import { SEGMENT_CHIP, type CustomerAddress, type CustomerDetail as Detail } from "./types";
import { MONO_STACK } from "@/shared/theme/fontStack";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card sx={{ p: 2.5 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="h3">{value}</Typography>
    </Card>
  );
}

function addressLines(a: CustomerAddress) {
  const street = [a.street, a.exterior_number].filter(Boolean).join(" ") + (a.interior_number ? ` int. ${a.interior_number}` : "");
  return [street, [a.neighborhood, a.city, a.state].filter(Boolean).join(", "), `C.P. ${a.postal_code}`];
}

/** Ficha del cliente: contacto, resumen de compras, direcciones y pedidos. */
export function CustomerDetail({ id, currency }: { id: number; currency: string }) {
  const [c, setC] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const { user } = useAuth();
  const [creditError, setCreditError] = useState("");
  const canEditCredit = !!user?.roles.includes("Administrador");

  useEffect(() => {
    const ctrl = new AbortController();
    customersApi.detail(id, ctrl.signal).then(setC).catch((e) => { if (!ctrl.signal.aborted) setError(errorMessage(e, "No se pudo cargar al cliente.")); });
    return () => ctrl.abort();
  }, [id]);

  if (error) return <Alert severity="error" action={<Button href="/admin/clientes" color="inherit">Clientes</Button>}>{error}</Alert>;
  if (!c) return <Skeleton variant="rounded" height={420} />;
  const s = c.stats;

  return (
    <Stack gap={3}>
      <Box>
        <Button href="/admin/clientes" startIcon={<ArrowBack />} color="inherit" size="small" sx={{ mb: 1 }}>Clientes</Button>
        <Stack direction="row" gap={1.5} alignItems="center" flexWrap="wrap">
          <Typography variant="h1" sx={{ fontSize: { xs: "1.5rem", md: "2rem" } }}>{c.name}</Typography>
          <Chip label={c.segment_label} color={SEGMENT_CHIP[c.segment].color} />
          {c.abandoned_cart && <Chip label="Carrito abandonado" color="warning" variant="outlined" />}
          {!c.is_active && <Chip label="Cuenta desactivada" color="error" variant="outlined" />}
        </Stack>
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" } }}>
        <Stat label="Total gastado" value={formatMoney(s.total_spent, currency)} />
        <Stat label="Pedidos" value={`${s.orders_count}${s.cancelled_count ? ` (${s.cancelled_count} cancelados)` : ""}`} />
        <Stat label="Ticket promedio" value={formatMoney(s.average_ticket, currency)} />
        <Stat label="Última compra" value={s.last_order_at ? formatDate(s.last_order_at) : "—"} />
      </Box>

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" }, alignItems: "start" }}>
        <Card sx={{ p: 2.5 }}>
          <Typography variant="h4" sx={{ mb: 1.5 }}>Datos y preferencias</Typography>
          <Stack gap={1}>
            <Typography><b>Correo:</b> {c.email}</Typography>
            <Typography><b>Teléfono:</b> {c.phone || "Sin teléfono"}</Typography>
            <Typography><b>Cliente desde:</b> {formatDate(c.joined)}</Typography>
            <Typography><b>Primera compra:</b> {s.first_order_at ? formatDate(s.first_order_at) : "Aún no compra"}</Typography>
            <Typography><b>Acepta promociones:</b> {c.accepts_marketing ? "Sí" : "No"}</Typography>
            <Box sx={{ mt: 0.5 }}>
              {canEditCredit ? (
                <>
                  <CreditSelect value={c.credit_days} onChange={async (d) => {
                    setCreditError("");
                    try { setC(await customersApi.setCredit(id, d)); } catch (e) { setCreditError(errorMessage(e, "No se pudo guardar el crédito.")); }
                  }} />
                  {creditError && <Typography color="error" variant="caption">{creditError}</Typography>}
                </>
              ) : (
                <Typography><b>Crédito:</b> {c.credit_days ? `hasta ${c.credit_days} días` : "Sin crédito"}</Typography>
              )}
            </Box>
            <Typography><b>Pago favorito:</b> {s.favorite_payment ?? "—"}</Typography>
            {c.cart_items > 0 && <Typography><b>Carrito:</b> {c.cart_items} {c.cart_items === 1 ? "producto" : "productos"} sin comprar</Typography>}
          </Stack>
          <Divider sx={{ my: 2 }} />
          <Typography variant="h4" sx={{ mb: 1 }}>Lo que más compra</Typography>
          {s.top_products.length === 0 ? (
            <Typography color="text.secondary">Aún no hay compras.</Typography>
          ) : (
            <Stack gap={0.5}>
              {s.top_products.map((p) => (
                <Stack key={p.name} direction="row" justifyContent="space-between"><span>{p.name}</span><b>{p.units} pzas</b></Stack>
              ))}
            </Stack>
          )}
        </Card>

        <Card sx={{ p: 2.5 }}>
          <Typography variant="h4" sx={{ mb: 1.5 }}>Direcciones</Typography>
          {c.addresses.length === 0 ? (
            <Typography color="text.secondary">No ha guardado direcciones.</Typography>
          ) : (
            <Stack gap={2} divider={<Divider />}>
              {c.addresses.map((a) => (
                <Box key={a.id}>
                  <Stack direction="row" gap={1} alignItems="center">
                    <Typography sx={{ fontWeight: 700 }}>{a.label}</Typography>
                    {a.is_default && <Chip size="small" label="Principal" />}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">{a.recipient_name} · {a.phone}</Typography>
                  {addressLines(a).map((l, i) => <Typography key={i} variant="body2">{l}</Typography>)}
                  {a.references && <Typography variant="body2" color="text.secondary">Ref.: {a.references}</Typography>}
                </Box>
              ))}
            </Stack>
          )}
        </Card>
      </Box>

      <Card>
        <Typography variant="h4" sx={{ px: 2.5, py: 1.5 }}>Pedidos</Typography>
        {c.orders.length === 0 ? (
          <Typography color="text.secondary" sx={{ px: 2.5, pb: 2.5 }}>Este cliente aún no ha hecho pedidos.</Typography>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow><TableCell>Pedido</TableCell><TableCell>Fecha</TableCell><TableCell>Estado</TableCell><TableCell align="right">Total</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {c.orders.map((o) => (
                  <TableRow key={o.number} hover>
                    <TableCell><Link href={`/admin/pedidos/${o.number}`} underline="hover" sx={{ fontFamily: MONO_STACK, fontWeight: 700 }}>{o.number}</Link></TableCell>
                    <TableCell>{formatDate(o.created_at)}</TableCell>
                    <TableCell><Chip size="small" label={o.status_label} color={o.status === "cancelled" ? "error" : o.status === "delivered" ? "success" : "default"} variant="outlined" /></TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{formatMoney(o.total, currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Stack>
  );
}
