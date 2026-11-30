"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState, type FormEvent } from "react";
import { authApi } from "@/features/auth/api";
import { errorMessage, fieldErrors } from "@/shared/api/errors";
import { tokenStore } from "@/shared/api/tokens";

export function PasswordForm() {
  const [form, setForm] = useState({ old: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setDone(false);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setErrors({});
    if (form.next !== form.confirm) {
      setErrors({ confirm: "Las contraseñas no coinciden." });
      return;
    }
    setBusy(true);
    try {
      // El servidor cierra las demás sesiones y entrega tokens nuevos para esta.
      const tokens = await authApi.changePassword(form.old, form.next);
      tokenStore.set(tokens.access, tokens.refresh);
      setForm({ old: "", next: "", confirm: "" });
      setDone(true);
    } catch (err) {
      const byField = fieldErrors(err);
      setErrors({ old: byField.old_password ?? "", next: byField.new_password ?? "" });
      if (!byField.old_password && !byField.new_password) setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card sx={{ p: { xs: 2.5, sm: 3 } }}>
      <Typography variant="h3" sx={{ mb: 0.5 }}>Cambiar contraseña</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Se cerrará tu sesión en otros dispositivos.</Typography>
      <Stack component="form" onSubmit={submit} gap={2}>
        {error && <Alert severity="error">{error}</Alert>}
        {done && <Alert severity="success">Contraseña actualizada.</Alert>}
        <TextField label="Contraseña actual" type="password" autoComplete="current-password" value={form.old} onChange={set("old")} error={!!errors.old} helperText={errors.old} required />
        <TextField label="Nueva contraseña" type="password" autoComplete="new-password" value={form.next} onChange={set("next")} error={!!errors.next} helperText={errors.next} required />
        <TextField label="Repite la nueva contraseña" type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} error={!!errors.confirm} helperText={errors.confirm} required />
        <Button type="submit" variant="contained" disabled={busy} sx={{ alignSelf: "flex-start" }}>{busy ? "Guardando…" : "Actualizar contraseña"}</Button>
      </Stack>
    </Card>
  );
}
