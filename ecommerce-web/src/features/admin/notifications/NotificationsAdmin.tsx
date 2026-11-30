"use client";

import SendOutlined from "@mui/icons-material/SendOutlined";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Pagination from "@mui/material/Pagination";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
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
import { useCallback, useEffect, useState } from "react";
import { NotificationItem } from "@/features/notifications/NotificationItem";
import { errorLines, fieldErrors } from "@/shared/api/errors";
import type { Paginated } from "@/shared/api/types";
import { formatDate } from "@/shared/lib/date";
import { campaignsApi } from "./api";
import { AUDIENCES, type Audience, type Campaign, type CustomerOption } from "./types";

const TITLE_MAX = 120;
const BODY_MAX = 500;
const PAGE_SIZE = 20;

const EMPTY = { title: "", body: "", link: "", audience: "all" as Audience, promotional: true };

export function NotificationsAdmin() {
  const [form, setForm] = useState(EMPTY);
  const [chosen, setChosen] = useState<CustomerOption[]>([]);
  const [options, setOptions] = useState<CustomerOption[]>([]);
  const [search, setSearch] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState("");

  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<Paginated<Campaign> | null>(null);
  const [historyError, setHistoryError] = useState("");

  const set = (patch: Partial<typeof EMPTY>) => { setForm((f) => ({ ...f, ...patch })); setDone(""); };

  const loadHistory = useCallback(() => {
    setHistoryError("");
    campaignsApi.list(page).then(setHistory).catch((e) => setHistoryError(errorLines(e)[0]));
  }, [page]);
  useEffect(loadHistory, [loadHistory]);

  // Cuántos lo recibirían (se recalcula al cambiar audiencia o tipo).
  useEffect(() => {
    if (form.audience === "users") { setCount(chosen.length); return; }
    const ctrl = new AbortController();
    setCount(null);
    campaignsApi.audienceCount(form.audience, form.promotional, ctrl.signal).then((r) => setCount(r.count)).catch(() => {});
    return () => ctrl.abort();
  }, [form.audience, form.promotional, chosen.length]);

  // Búsqueda de clientes al escribir (con una pausa corta para no preguntar en cada letra).
  useEffect(() => {
    if (form.audience !== "users" || search.trim().length < 2) { setOptions([]); return; }
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      campaignsApi.customers(search.trim(), ctrl.signal).then(setOptions).catch(() => {});
    }, 250);
    return () => { window.clearTimeout(t); ctrl.abort(); };
  }, [search, form.audience]);

  const titleOk = form.title.trim().length > 0 && form.title.length <= TITLE_MAX;
  const bodyOk = form.body.trim().length > 0 && form.body.length <= BODY_MAX;
  const hasPeople = form.audience !== "users" || chosen.length > 0;
  const canSend = titleOk && bodyOk && hasPeople && count !== 0 && !busy;

  const send = async () => {
    setBusy(true);
    setProblems([]);
    setErrors({});
    try {
      const sent = await campaignsApi.send({
        title: form.title.trim(), body: form.body.trim(), link: form.link.trim(),
        audience: form.audience, promotional: form.promotional, user_ids: chosen.map((c) => c.id),
      });
      setDone(`Aviso enviado a ${sent.recipients_count} ${sent.recipients_count === 1 ? "cliente" : "clientes"}.`);
      setForm(EMPTY);
      setChosen([]);
      setConfirm(false);
      if (page === 1) loadHistory(); else setPage(1);
    } catch (e) {
      setConfirm(false);
      setErrors(fieldErrors(e));
      setProblems(errorLines(e));
    } finally {
      setBusy(false);
    }
  };

  const audienceInfo = AUDIENCES.find((a) => a.value === form.audience)!;
  const who = form.audience === "users" ? `${chosen.length} ${chosen.length === 1 ? "cliente elegido" : "clientes elegidos"}` : audienceInfo.label.toLowerCase();

  return (
    <Stack gap={3} sx={{ maxWidth: 1100 }}>
      <Box>
        <Typography variant="h2">Notificaciones</Typography>
        <Typography color="text.secondary">Manda un aviso que aparece en la campana de tus clientes cuando entren a la tienda.</Typography>
      </Box>

      {done && <Alert severity="success" onClose={() => setDone("")}>{done}</Alert>}
      {problems.length > 0 && (
        <Alert severity="error" onClose={() => setProblems([])}>
          {problems.length === 1 ? problems[0] : <ul style={{ margin: 0, paddingLeft: 18 }}>{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        </Alert>
      )}

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1fr 380px" }, alignItems: "start" }}>
        <Card sx={{ p: { xs: 2, md: 3 } }}>
          <Stack gap={2.5}>
            <TextField
              label="Título" value={form.title} onChange={(e) => set({ title: e.target.value })} required fullWidth
              error={!!errors.title || form.title.length > TITLE_MAX} helperText={errors.title ?? `${form.title.length}/${TITLE_MAX}`}
            />
            <TextField
              label="Mensaje" value={form.body} onChange={(e) => set({ body: e.target.value })} required fullWidth multiline minRows={3}
              error={!!errors.body || form.body.length > BODY_MAX} helperText={errors.body ?? `${form.body.length}/${BODY_MAX}`}
            />
            <TextField
              label="Enlace (opcional)" value={form.link} onChange={(e) => set({ link: e.target.value })} fullWidth placeholder="/productos"
              error={!!errors.link} helperText={errors.link ?? "A dónde lleva el aviso: una página de tu tienda (como /productos o /categoria/ofertas) o un enlace que empiece con https://"}
            />

            <Box>
              <Typography sx={{ fontWeight: 700, mb: 0.5 }}>¿A quién se lo mandas?</Typography>
              <RadioGroup value={form.audience} onChange={(e) => set({ audience: e.target.value as Audience })}>
                {AUDIENCES.map((a) => (
                  <FormControlLabel key={a.value} value={a.value} control={<Radio />} label={<span>{a.label}<Typography component="span" variant="caption" color="text.secondary" sx={{ display: "block" }}>{a.hint}</Typography></span>} sx={{ alignItems: "flex-start", mb: 0.5 }} />
                ))}
              </RadioGroup>
            </Box>

            {form.audience === "users" ? (
              <Autocomplete
                multiple filterSelectedOptions options={options} value={chosen}
                onChange={(_, v) => { setChosen(v); setDone(""); }}
                inputValue={search} onInputChange={(_, v, reason) => { if (reason !== "reset") setSearch(v); }}
                getOptionLabel={(o) => o.name && o.name !== o.email ? `${o.name} (${o.email})` : o.email}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                noOptionsText={search.trim().length < 2 ? "Escribe al menos 2 letras del nombre o correo" : "Sin resultados"}
                renderInput={(params) => <TextField {...params} label="Buscar clientes" error={!!errors.user_ids} helperText={errors.user_ids ?? "Por nombre o correo."} />}
              />
            ) : (
              <Box>
                <FormControlLabel
                  control={<Switch checked={form.promotional} onChange={(e) => set({ promotional: e.target.checked })} />}
                  label="Es una promoción"
                />
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", ml: 6, mt: -0.5 }}>
                  {form.promotional
                    ? "Solo la reciben quienes aceptaron promociones. Úsalo para ofertas y novedades."
                    : "La reciben todos, aunque no acepten promociones. Úsalo solo para avisos importantes (cierres, cambios de horario)."}
                </Typography>
              </Box>
            )}

            <Stack direction="row" alignItems="center" justifyContent="space-between" gap={2} flexWrap="wrap">
              <Typography color={count === 0 ? "error" : "text.secondary"}>
                {count === null ? "Calculando destinatarios…" : count === 0 ? "Nadie recibiría este aviso: elige otra audiencia." : `Lo recibirán ${count} ${count === 1 ? "cliente" : "clientes"}.`}
              </Typography>
              <Button variant="contained" size="large" startIcon={<SendOutlined />} disabled={!canSend} onClick={() => setConfirm(true)}>Enviar aviso</Button>
            </Stack>
          </Stack>
        </Card>

        <Box sx={{ position: { lg: "sticky" }, top: { lg: 16 } }}>
          <Typography variant="overline" color="text.secondary">Así lo verá el cliente</Typography>
          <Card sx={{ p: 2, mt: 0.5, bgcolor: "action.hover" }}>
            <NotificationItem n={{ id: 0, kind: form.audience !== "users" && form.promotional ? "promo" : "system", title: form.title.trim() || "Título del aviso", body: form.body.trim() || "Aquí irá tu mensaje.", link: form.link, read: false, created_at: new Date().toISOString() }} />
          </Card>
        </Box>
      </Box>

      <Box>
        <Typography variant="h3" sx={{ mb: 1.5 }}>Avisos enviados</Typography>
        {historyError && <Alert severity="error">{historyError}</Alert>}
        {!history && !historyError && <Skeleton variant="rounded" height={160} />}
        {history && (
          <>
            {!history.count ? <Typography color="text.secondary">Todavía no has enviado ningún aviso.</Typography> : (
              <TableContainer component={Card}>
                <Table size="small" sx={{ minWidth: 640 }}>
                  <TableHead><TableRow><TableCell>Aviso</TableCell><TableCell>Audiencia</TableCell><TableCell align="right">Destinatarios</TableCell><TableCell>Enviado</TableCell></TableRow></TableHead>
                  <TableBody>
                    {history.results.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell sx={{ maxWidth: 360 }}>
                          <Typography sx={{ fontWeight: 600 }}>{c.title}</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: "block", overflowWrap: "anywhere" }}>{c.body}</Typography>
                        </TableCell>
                        <TableCell>{c.audience_label}{c.audience !== "users" && <Chip size="small" variant="outlined" label={c.promotional ? "Promoción" : "Aviso"} sx={{ ml: 1 }} />}</TableCell>
                        <TableCell align="right">{c.recipients_count}</TableCell>
                        <TableCell>{formatDate(c.created_at)}<Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>{c.created_by_name}</Typography></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            {history.count > PAGE_SIZE && <Pagination count={Math.ceil(history.count / PAGE_SIZE)} page={page} onChange={(_, p) => setPage(p)} color="primary" sx={{ display: "flex", justifyContent: "center", mt: 2 }} />}
          </>
        )}
      </Box>

      <Dialog open={confirm} onClose={() => !busy && setConfirm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>¿Enviar este aviso?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Se enviará a {count ?? "…"} {count === 1 ? "cliente" : "clientes"} ({who}). Una vez enviado no se puede deshacer.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" disabled={busy} onClick={() => setConfirm(false)}>Cancelar</Button>
          <Button variant="contained" disabled={busy} onClick={send}>{busy ? "Enviando…" : "Sí, enviar"}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
