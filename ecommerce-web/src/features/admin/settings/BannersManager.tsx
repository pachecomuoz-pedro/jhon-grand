"use client";

import AddIcon from "@mui/icons-material/Add";
import ArrowDownward from "@mui/icons-material/ArrowDownward";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import EditOutlined from "@mui/icons-material/EditOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorLines } from "@/shared/api/errors";
import { settingsApi } from "./api";
import type { AdminBanner } from "./types";

const sorted = (list: AdminBanner[]) => [...list].sort((a, b) => a.order - b.order || a.id - b.id);
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

interface Form {
  title: string; subtitle: string; link_url: string; button_text: string;
  is_active: boolean; starts_at: string; ends_at: string;
  image: File | null; mobile: File | null; clearMobile: boolean;
}

const emptyForm = (b?: AdminBanner): Form => ({
  title: b?.title ?? "", subtitle: b?.subtitle ?? "", link_url: b?.link_url ?? "", button_text: b?.button_text ?? "",
  is_active: b?.is_active ?? true, starts_at: toLocal(b?.starts_at ?? null), ends_at: toLocal(b?.ends_at ?? null),
  image: null, mobile: null, clearMobile: false,
});

function FilePick({ label, file, current, onFile, onClear }: { label: string; file: File | null; current?: string | null; onFile: (f: File | null) => void; onClear?: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const shown = url ?? current;
  return (
    <Stack gap={1}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{label}</Typography>
      {shown && <Box component="img" src={shown} alt="" sx={{ width: "100%", maxHeight: 140, objectFit: "cover", borderRadius: 2, border: 1, borderColor: "divider" }} />}
      <Stack direction="row" gap={1}>
        <Button component="label" size="small" variant="outlined" color="inherit">
          {shown ? "Cambiar" : "Elegir imagen"}
          <input hidden type="file" accept="image/*" onChange={(e) => { onFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
        </Button>
        {onClear && current && !file && <Button size="small" color="inherit" onClick={onClear}>Quitar</Button>}
      </Stack>
    </Stack>
  );
}

function BannerDialog({ open, banner, onClose, onSaved }: { open: boolean; banner: AdminBanner | null; onClose: () => void; onSaved: (b: AdminBanner) => void }) {
  const [f, setF] = useState<Form>(emptyForm());
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setF(emptyForm(banner ?? undefined)); setProblems([]); } }, [open, banner]);
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));

  async function save() {
    if (!banner && !f.image) return setProblems(["Elige la imagen del banner."]);
    const form = new FormData();
    form.append("title", f.title.trim());
    form.append("subtitle", f.subtitle.trim());
    form.append("link_url", f.link_url.trim());
    form.append("button_text", f.button_text.trim());
    form.append("is_active", String(f.is_active));
    form.append("starts_at", f.starts_at ? new Date(f.starts_at).toISOString() : "");
    form.append("ends_at", f.ends_at ? new Date(f.ends_at).toISOString() : "");
    if (f.image) form.append("image", f.image);
    if (f.mobile) form.append("mobile_image", f.mobile);
    else if (f.clearMobile) form.append("clear_mobile_image", "true");
    setBusy(true);
    setProblems([]);
    try {
      onSaved(banner ? await settingsApi.updateBanner(banner.id, form) : await settingsApi.createBanner(form));
      onClose();
    } catch (e) {
      setProblems(errorLines(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{banner ? "Editar banner" : "Nuevo banner"}</DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ pt: 1 }}>
          {problems.length > 0 && <Alert severity="error">{problems.join(" ")}</Alert>}
          <FilePick label="Imagen principal (recomendado 1920×700)" file={f.image} current={banner?.image} onFile={(image) => set({ image })} />
          <FilePick label="Imagen para celular (opcional)" file={f.mobile} current={f.clearMobile ? null : banner?.mobile_image} onFile={(mobile) => set({ mobile, clearMobile: false })} onClear={() => set({ clearMobile: true })} />
          <TextField label="Título" value={f.title} onChange={(e) => set({ title: e.target.value })} slotProps={{ htmlInput: { maxLength: 120 } }} />
          <TextField label="Subtítulo" value={f.subtitle} onChange={(e) => set({ subtitle: e.target.value })} slotProps={{ htmlInput: { maxLength: 200 } }} />
          <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
            <TextField label="Texto del botón" value={f.button_text} onChange={(e) => set({ button_text: e.target.value })} fullWidth slotProps={{ htmlInput: { maxLength: 40 } }} />
            <TextField label="Enlace" placeholder="/productos" value={f.link_url} onChange={(e) => set({ link_url: e.target.value })} fullWidth />
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
            <TextField label="Visible desde" type="datetime-local" value={f.starts_at} onChange={(e) => set({ starts_at: e.target.value })} fullWidth slotProps={{ inputLabel: { shrink: true } }} />
            <TextField label="Visible hasta" type="datetime-local" value={f.ends_at} onChange={(e) => set({ ends_at: e.target.value })} fullWidth slotProps={{ inputLabel: { shrink: true } }} />
          </Stack>
          <FormControlLabel control={<Switch checked={f.is_active} onChange={(e) => set({ is_active: e.target.checked })} />} label="Activo" />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button variant="contained" onClick={save} disabled={busy}>{busy ? "Guardando…" : "Guardar banner"}</Button>
      </DialogActions>
    </Dialog>
  );
}

export function BannersManager({ banners, onChange }: { banners: AdminBanner[]; onChange: (b: AdminBanner[]) => void }) {
  const [editing, setEditing] = useState<AdminBanner | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string[]>([]);
  const list = sorted(banners);

  const upsert = (b: AdminBanner) => onChange(banners.some((x) => x.id === b.id) ? banners.map((x) => (x.id === b.id ? b : x)) : [...banners, b]);

  async function guard(action: () => Promise<void>) {
    setError([]);
    try { await action(); } catch (e) { setError(errorLines(e)); }
  }

  const move = (index: number, dir: -1 | 1) => guard(async () => {
    const other = list[index + dir];
    const me = list[index];
    if (!other) return;
    // Se renumera toda la lista para que el orden sea siempre 0…n
    const next = [...list];
    next[index] = other; next[index + dir] = me;
    let result = banners;
    for (const [i, b] of next.entries()) {
      if (b.order === i) continue;
      const updated = await settingsApi.patchBanner(b.id, { order: i });
      result = result.map((x) => (x.id === updated.id ? updated : x));
    }
    onChange(result);
  });

  return (
    <Stack gap={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography color="text.secondary">Imágenes que giran en el inicio de la tienda.</Typography>
        <Button startIcon={<AddIcon />} variant="contained" onClick={() => { setEditing(null); setOpen(true); }}>Nuevo banner</Button>
      </Stack>
      {error.length > 0 && <Alert severity="error" onClose={() => setError([])}>{error.join(" ")}</Alert>}
      {!list.length && <Typography color="text.secondary">Aún no hay banners.</Typography>}
      {list.map((b, i) => (
        <Stack key={b.id} direction="row" gap={2} alignItems="center" sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 3, opacity: b.is_active ? 1 : 0.6 }}>
          <Box component="img" src={b.image} alt="" sx={{ width: 120, height: 56, objectFit: "cover", borderRadius: 2, flexShrink: 0 }} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 600 }}>{b.title || "Sin título"}</Typography>
            <Typography variant="caption" color="text.secondary">{b.is_active ? "Activo" : "Oculto"}</Typography>
          </Box>
          <Switch size="small" checked={b.is_active} onChange={(e) => guard(async () => upsert(await settingsApi.patchBanner(b.id, { is_active: e.target.checked })))} slotProps={{ input: { "aria-label": "Banner activo" } }} />
          <IconButton size="small" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir"><ArrowUpward fontSize="small" /></IconButton>
          <IconButton size="small" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="Bajar"><ArrowDownward fontSize="small" /></IconButton>
          <IconButton size="small" onClick={() => { setEditing(b); setOpen(true); }} aria-label="Editar"><EditOutlined fontSize="small" /></IconButton>
          <IconButton size="small" onClick={() => { if (window.confirm("¿Eliminar este banner?")) guard(async () => { await settingsApi.deleteBanner(b.id); onChange(banners.filter((x) => x.id !== b.id)); }); }} aria-label="Eliminar"><DeleteOutline fontSize="small" /></IconButton>
        </Stack>
      ))}
      <BannerDialog open={open} banner={editing} onClose={() => setOpen(false)} onSaved={upsert} />
    </Stack>
  );
}
