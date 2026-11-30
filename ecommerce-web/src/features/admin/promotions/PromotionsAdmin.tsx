"use client";

import AddOutlined from "@mui/icons-material/AddOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Pagination from "@mui/material/Pagination";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import type { Paginated } from "@/shared/api/types";
import { formatDate } from "@/shared/lib/date";
import { EmptyState } from "@/shared/ui/EmptyState";
import { settingsApi } from "../settings/api";
import { promotionsApi } from "./api";
import { PromotionDialog } from "./PromotionDialog";
import { KIND_LABEL, STATUS_LABEL, type Promotion } from "./types";

const PAGE_SIZE = 20;
const TABS = [
  { value: "", label: "Todas" },
  { value: "coupon", label: "Cupones" },
  { value: "automatic", label: "Descuentos automáticos" },
  { value: "gift", label: "Regalos por compra" },
];

function benefit(p: Promotion): string {
  if (p.kind === "gift") return `Compra ${p.buy_quantity} → regalo: ${p.gift_name ?? "—"}`;
  const v = p.discount_type === "percent" ? `${Number(p.value)}%` : `$${Number(p.value).toFixed(2)}`;
  return `${v} de descuento${Number(p.min_subtotal) > 0 ? ` desde $${Number(p.min_subtotal).toFixed(2)}` : ""}`;
}

function validity(p: Promotion): string {
  if (!p.starts_at && !p.ends_at) return "Sin fecha límite";
  return [p.starts_at ? `Desde ${formatDate(p.starts_at)}` : "", p.ends_at ? `hasta ${formatDate(p.ends_at)}` : ""].filter(Boolean).join(" ");
}

/** Sección completa de promociones: cupones, descuentos automáticos para todos y regalos por compra. */
export function PromotionsAdmin() {
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<Promotion> | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [dialog, setDialog] = useState(false);
  const [removing, setRemoving] = useState<Promotion | null>(null);
  const [notice, setNotice] = useState("");
  const [moduleOn, setModuleOn] = useState<boolean | null>(null);
  const [enabling, setEnabling] = useState(false);

  useEffect(() => {
    settingsApi.get().then((c) => setModuleOn(c.enable_coupons)).catch(() => setModuleOn(null));
  }, []);

  async function enableModule() {
    setEnabling(true);
    try {
      const form = new FormData();
      form.append("enable_coupons", "true");
      const c = await settingsApi.update(form);
      setModuleOn(c.enable_coupons);
    } catch (e) {
      setNotice(errorMessage(e, "No se pudo activar el módulo."));
    } finally {
      setEnabling(false);
    }
  }

  const load = useCallback(() => {
    setError("");
    return promotionsApi.list({ kind: kind || undefined, page }).then(setData).catch((e) => setError(errorMessage(e, "No se pudieron cargar las promociones.")));
  }, [kind, page]);

  useEffect(() => { void load(); }, [load]);

  const open = (p: Promotion | null) => { setEditing(p); setDialog(true); };

  async function toggle(p: Promotion) {
    try {
      await promotionsApi.update(p.id, { is_active: !p.is_active });
      void load();
    } catch (e) {
      setNotice(errorMessage(e));
    }
  }

  async function remove() {
    if (!removing) return;
    try {
      await promotionsApi.remove(removing.id);
      setRemoving(null);
      void load();
    } catch (e) {
      setRemoving(null);
      setNotice(errorMessage(e, "No se pudo eliminar."));
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.count / PAGE_SIZE)) : 1;

  return (
    <Stack gap={3}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
        <Typography color="text.secondary" sx={{ maxWidth: 640 }}>
          Si varias promociones aplican a una compra, solo se usa la que más beneficia al cliente; no se suman.
        </Typography>
        <Button variant="contained" startIcon={<AddOutlined />} onClick={() => open(null)}>Nueva promoción</Button>
      </Stack>

      {moduleOn === false && (
        <Alert
          severity="warning"
          action={<Button color="inherit" size="small" disabled={enabling} onClick={enableModule}>{enabling ? "Activando…" : "Activar ahora"}</Button>}
        >
          <b>El módulo de promociones está apagado.</b> Mientras siga así, los clientes no ven el campo de cupón ni se aplica ningún descuento o regalo. La tienda puede tardar hasta un minuto en reflejar el cambio.
        </Alert>
      )}
      {notice && <Alert severity="warning" onClose={() => setNotice("")}>{notice}</Alert>}
      {error && <Alert severity="error" action={<Button color="inherit" onClick={() => load()}>Reintentar</Button>}>{error}</Alert>}

      <Card>
        <Tabs value={kind} onChange={(_, v) => { setKind(v); setPage(1); }} variant="scrollable" scrollButtons="auto" sx={{ px: 1, borderBottom: 1, borderColor: "divider" }}>
          {TABS.map((t) => <Tab key={t.value} value={t.value} label={t.label} />)}
        </Tabs>
        {!data && !error && <Skeleton variant="rounded" height={240} sx={{ m: 2 }} />}
        {data && data.results.length === 0 && (
          <EmptyState title="Aún no hay promociones" text="Crea un cupón, un descuento para todos o un regalo por compra." />
        )}
        {data && data.results.length > 0 && (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Promoción</TableCell>
                  <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>Beneficio</TableCell>
                  <TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>Vigencia</TableCell>
                  <TableCell align="right">Usos</TableCell>
                  <TableCell>Estado</TableCell>
                  <TableCell align="center">Activa</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {data.results.map((p) => {
                  const st = STATUS_LABEL[p.status];
                  return (
                    <TableRow key={p.id} hover>
                      <TableCell>
                        <Typography sx={{ fontWeight: 600 }}>{p.name}</Typography>
                        <Stack direction="row" gap={0.75} alignItems="center">
                          <Typography variant="body2" color="text.secondary">{KIND_LABEL[p.kind]}</Typography>
                          {p.code && <Chip size="small" label={p.code} sx={{ fontFamily: "monospace" }} />}
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>{benefit(p)}<Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>{p.scope_label}</Typography></TableCell>
                      <TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>{validity(p)}</TableCell>
                      <TableCell align="right">{p.used_count}{p.max_redemptions ? ` / ${p.max_redemptions}` : ""}</TableCell>
                      <TableCell><Chip size="small" label={st.label} color={st.color} variant={p.status === "active" ? "filled" : "outlined"} /></TableCell>
                      <TableCell align="center">
                        <Switch checked={p.is_active} onChange={() => toggle(p)} slotProps={{ input: { "aria-label": `Activar ${p.name}` } }} />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                        <Button size="small" onClick={() => open(p)}>Editar</Button>
                        <Button size="small" color="error" onClick={() => setRemoving(p)}>Eliminar</Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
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

      <PromotionDialog open={dialog} promo={editing} onClose={() => setDialog(false)} onSaved={() => void load()} />

      <Dialog open={!!removing} onClose={() => setRemoving(null)}>
        <DialogTitle>¿Eliminar «{removing?.name}»?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Si ya se usó en pedidos no se podrá eliminar; desactívala en su lugar.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setRemoving(null)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={remove}>Eliminar</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
