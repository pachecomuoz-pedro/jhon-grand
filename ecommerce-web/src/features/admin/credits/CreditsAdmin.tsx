"use client";

import Refresh from "@mui/icons-material/Refresh";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Pagination from "@mui/material/Pagination";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import { formatDay } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { EmptyState } from "@/shared/ui/EmptyState";
import { adminCreditsApi, type CreditList, type CreditRow } from "./api";

const PAGE_SIZE = 20;

function Stat({ label, value, tone }: { label: string; value: string; tone?: "error" }) {
  return (
    <Card sx={{ p: 2.5 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="h3" color={tone === "error" ? "error.main" : undefined}>{value}</Typography>
    </Card>
  );
}

function dueChip(r: CreditRow) {
  if (r.days_left === null) return <Chip size="small" label="Sin fecha" />;
  if (r.overdue) return <Chip size="small" color="error" label={`Vencido hace ${Math.abs(r.days_left)} ${Math.abs(r.days_left) === 1 ? "día" : "días"}`} />;
  if (r.days_left === 0) return <Chip size="small" color="warning" label="Vence hoy" />;
  return <Chip size="small" color={r.days_left <= 5 ? "warning" : "default"} variant="outlined" label={`Faltan ${r.days_left} ${r.days_left === 1 ? "día" : "días"}`} />;
}

/** Pedidos a crédito que todavía no se pagan. Al marcarlos como pagados pasan a «Pagos» con la etiqueta de crédito. */
export function CreditsAdmin({ currency }: { currency: string }) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<CreditList | null>(null);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState<CreditRow | null>(null);
  const [via, setVia] = useState("transfer");
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState("");

  useEffect(() => {
    const t = setTimeout(() => { setSearch(text.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    const ctrl = new AbortController();
    adminCreditsApi
      .list({ search, overdue: overdueOnly ? "1" : undefined, page }, ctrl.signal)
      .then((d) => { setData(d); setError(""); })
      .catch((e) => { if (!ctrl.signal.aborted) setError(errorMessage(e, "No se pudo cargar la lista de créditos.")); });
    return () => ctrl.abort();
  }, [search, overdueOnly, page, attempt]);

  async function confirmPaid() {
    if (!paying) return;
    setBusy(true); setPayError("");
    try {
      await adminCreditsApi.markPaid(paying.number, via);
      setPaying(null);
      setAttempt((n) => n + 1);
    } catch (e) {
      setPayError(errorMessage(e, "No se pudo marcar como pagado."));
    } finally {
      setBusy(false);
    }
  }

  const pages = data ? Math.ceil(data.count / PAGE_SIZE) : 0;
  const s = data?.summary;

  return (
    <Stack gap={2.5}>
      {s && (
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" } }}>
          <Stat label="Por cobrar" value={formatMoney(s.pending_amount, currency)} />
          <Stat label="Pedidos a crédito abiertos" value={String(s.count)} />
          <Stat label={`Vencido (${s.overdue_count})`} value={formatMoney(s.overdue_amount, currency)} tone={s.overdue_count ? "error" : undefined} />
        </Box>
      )}

      <Stack direction={{ xs: "column", md: "row" }} gap={1.5} alignItems={{ md: "center" }}>
        <TextField size="small" label="Buscar" placeholder="Pedido, cliente o correo" value={text} onChange={(e) => setText(e.target.value)} sx={{ flex: 1, maxWidth: { md: 380 } }} />
        <FormControlLabel control={<Switch checked={overdueOnly} onChange={(e) => { setOverdueOnly(e.target.checked); setPage(1); }} />} label="Solo vencidos" />
        <IconButton onClick={() => setAttempt((n) => n + 1)} aria-label="Actualizar" sx={{ alignSelf: { xs: "flex-start", md: "center" } }}><Refresh /></IconButton>
      </Stack>

      {error ? (
        <Alert severity="error">{error}</Alert>
      ) : !data ? (
        <Skeleton variant="rounded" height={320} />
      ) : !data.count ? (
        <EmptyState title="Sin créditos pendientes" text={overdueOnly ? "No hay pedidos vencidos." : "Cuando un cliente pague a crédito, su pedido aparecerá aquí hasta que lo liquide."} />
      ) : (
        <>
          <Card>
            <TableContainer>
              <Table sx={{ minWidth: 900 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Pedido</TableCell><TableCell>Cliente</TableCell><TableCell>Plazo</TableCell>
                    <TableCell>Vence</TableCell><TableCell align="right">Monto</TableCell><TableCell align="right" />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.results.map((r) => (
                    <TableRow key={r.number} hover>
                      <TableCell><Link href={`/admin/pedidos/${r.number}`} sx={{ fontWeight: 700 }}>{r.number}</Link></TableCell>
                      <TableCell>
                        <Box sx={{ fontWeight: 600 }}>{r.customer_name}</Box>
                        <Typography variant="caption" color="text.secondary">{r.customer_email}</Typography>
                      </TableCell>
                      <TableCell>{r.credit_days ? `${r.credit_days} días` : "—"}</TableCell>
                      <TableCell>
                        {r.credit_due_date ? formatDay(r.credit_due_date) : "—"}
                        <Box sx={{ mt: 0.5 }}>{dueChip(r)}</Box>
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatMoney(r.total, currency)}</TableCell>
                      <TableCell align="right">
                        <Button size="small" variant="outlined" color="success" onClick={() => { setPaying(r); setVia("transfer"); setPayError(""); }}>Marcar como pagado</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
          {pages > 1 && <Pagination count={pages} page={page} onChange={(_, p) => setPage(p)} sx={{ alignSelf: "center" }} />}
        </>
      )}

      <Dialog open={!!paying} onClose={() => !busy && setPaying(null)} fullWidth maxWidth="xs">
        <DialogTitle>¿Marcar {paying?.number} como pagado?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 2 }}>Sale de esta lista y pasa a «Pagos» con la etiqueta de crédito.</Typography>
          {payError && <Alert severity="error" sx={{ mb: 2 }}>{payError}</Alert>}
          <TextField select fullWidth size="small" label="¿Cómo pagó el cliente?" value={via} onChange={(e) => setVia(e.target.value)}>
            <MenuItem value="transfer">Transferencia</MenuItem>
            <MenuItem value="cash">Efectivo</MenuItem>
            <MenuItem value="other">Otro</MenuItem>
          </TextField>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setPaying(null)} disabled={busy}>Volver</Button>
          <Button variant="contained" onClick={confirmPaid} disabled={busy}>{busy ? "Guardando…" : "Confirmar"}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
