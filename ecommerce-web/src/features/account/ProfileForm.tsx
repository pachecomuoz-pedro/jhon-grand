"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState, type FormEvent } from "react";
import { authApi } from "@/features/auth/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { errorMessage, fieldErrors } from "@/shared/api/errors";

export function ProfileForm() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ first_name: user?.first_name ?? "", last_name: user?.last_name ?? "", phone: user?.phone ?? "" });
  const [marketing, setMarketing] = useState(!!user?.accepts_marketing);
  const isCustomer = user?.accepts_marketing !== null && user?.accepts_marketing !== undefined;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setErrors({});
    try {
      setUser(await authApi.updateProfile(isCustomer ? { ...form, accepts_marketing: marketing } : form));
      setSaved(true);
    } catch (err) {
      const byField = fieldErrors(err);
      setErrors(byField);
      if (!Object.keys(byField).length) setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card sx={{ p: { xs: 2.5, sm: 3 } }}>
      <Typography variant="h3" sx={{ mb: 2 }}>Mis datos</Typography>
      <Stack component="form" onSubmit={submit} gap={2}>
        {error && <Alert severity="error">{error}</Alert>}
        {saved && <Alert severity="success">Datos actualizados.</Alert>}
        <TextField label="Correo electrónico" value={user?.email ?? ""} disabled helperText="El correo no se puede cambiar." />
        <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
          <TextField label="Nombre" value={form.first_name} onChange={set("first_name")} error={!!errors.first_name} helperText={errors.first_name} required fullWidth />
          <TextField label="Apellido" value={form.last_name} onChange={set("last_name")} error={!!errors.last_name} helperText={errors.last_name} fullWidth />
        </Stack>
        <TextField label="Teléfono" type="tel" value={form.phone} onChange={set("phone")} error={!!errors.phone} helperText={errors.phone} />
        {isCustomer && (
          <FormControlLabel
            control={<Checkbox checked={marketing} onChange={(e) => { setSaved(false); setMarketing(e.target.checked); }} />}
            label="Quiero recibir promociones y novedades de la tienda"
          />
        )}
        <Button type="submit" variant="contained" disabled={busy} sx={{ alignSelf: "flex-start" }}>{busy ? "Guardando…" : "Guardar cambios"}</Button>
      </Stack>
    </Card>
  );
}
