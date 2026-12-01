"use client";

import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState, type FormEvent } from "react";
import { errorLines, fieldErrors } from "@/shared/api/errors";
import { catalogApi } from "../api";
import type { AdminCategory } from "../types";

interface Props {
  open: boolean;
  category: AdminCategory | null; // null = crear
  categories: AdminCategory[];
  labels: Map<number, string>;
  onClose: () => void;
  onSaved: () => void;
}

export function CategoryDialog({ open, category, categories, labels, onClose, onSaved }: Props) {
  const [form, setForm] = useState({ name: "", parent: "" as number | "", description: "", order: "0", is_active: true });
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [imageActive, setImageActive] = useState<File | null>(null);
  const [previewActive, setPreviewActive] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setProblems([]);
    setImage(null);
    setImageActive(null);
    setPreview(category?.image ?? null);
    setPreviewActive(category?.image_active ?? null);
    setForm(category
      ? { name: category.name, parent: category.parent ?? "", description: category.description, order: String(category.order), is_active: category.is_active }
      : { name: "", parent: "", description: "", order: "0", is_active: true });
  }, [open, category]);

  useEffect(() => {
    if (!image) return;
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  useEffect(() => {
    if (!imageActive) return;
    const url = URL.createObjectURL(imageActive);
    setPreviewActive(url);
    return () => URL.revokeObjectURL(url);
  }, [imageActive]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setProblems([]);
    const data = { name: form.name.trim(), parent: form.parent === "" ? null : form.parent, description: form.description.trim(), order: Number(form.order) || 0, is_active: form.is_active };
    try {
      if (category) await catalogApi.updateCategory(category.id, data, image, imageActive);
      else await catalogApi.createCategory(data, image, imageActive);
      onSaved();
      onClose();
    } catch (err) {
      const byField = fieldErrors(err);
      setErrors(byField);
      if (!Object.keys(byField).length) setProblems(errorLines(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit}>
        <DialogTitle>{category ? "Editar categoría" : "Nueva categoría"}</DialogTitle>
        <DialogContent>
          <Stack gap={2} sx={{ pt: 1 }}>
            {problems.length > 0 && <Alert severity="error">{problems.join(" ")}</Alert>}
            <TextField label="Nombre" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required error={!!errors.name} helperText={errors.name} />
            <TextField select label="Categoría padre" value={form.parent} onChange={(e) => setForm((f) => ({ ...f, parent: e.target.value === "" ? "" : Number(e.target.value) }))} error={!!errors.parent} helperText={errors.parent ?? "Déjala vacía para que sea una categoría principal."} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
              <MenuItem value="">Ninguna (principal)</MenuItem>
              {categories.filter((c) => c.id !== category?.id).map((c) => <MenuItem key={c.id} value={c.id}>{labels.get(c.id)}</MenuItem>)}
            </TextField>
            <TextField label="Descripción (opcional)" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} multiline minRows={2} />
            <Stack direction="row" gap={2} alignItems="center">
              <TextField label="Orden" type="number" value={form.order} onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))} sx={{ width: 120 }} slotProps={{ htmlInput: { min: 0 } }} helperText="Menor = primero" />
              <FormControlLabel control={<Switch checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} />} label="Activa (visible en la tienda)" />
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} gap={3}>
              <Stack direction="row" gap={2} alignItems="center">
                <Avatar src={preview ?? undefined} sx={{ width: 64, height: 64 }}>{form.name.charAt(0).toUpperCase()}</Avatar>
                <Stack>
                  <Button component="label" variant="outlined" color="inherit" size="small">
                    {preview ? "Cambiar imagen" : "Subir imagen"}
                    <input hidden type="file" accept="image/*" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
                  </Button>
                  <Typography variant="caption" color={errors.image ? "error" : "text.secondary"}>{errors.image ?? "Normal. Máx. 3 MB."}</Typography>
                </Stack>
              </Stack>
              <Stack direction="row" gap={2} alignItems="center">
                <Avatar src={previewActive ?? undefined} sx={{ width: 64, height: 64, bgcolor: "primary.main", color: "primary.contrastText" }}>{form.name.charAt(0).toUpperCase()}</Avatar>
                <Stack>
                  <Button component="label" variant="outlined" color="inherit" size="small">
                    {previewActive ? "Cambiar seleccionada" : "Subir seleccionada"}
                    <input hidden type="file" accept="image/*" onChange={(e) => setImageActive(e.target.files?.[0] ?? null)} />
                  </Button>
                  <Typography variant="caption" color={errors.image_active ? "error" : "text.secondary"}>{errors.image_active ?? "Al seleccionarla. Opcional."}</Typography>
                </Stack>
              </Stack>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
