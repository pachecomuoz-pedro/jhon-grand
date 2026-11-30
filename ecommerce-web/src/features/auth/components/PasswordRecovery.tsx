"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState, type FormEvent, type ReactNode } from "react";
import { errorMessage, fieldErrors } from "@/shared/api/errors";
import { authApi } from "../api";

function Shell({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <Card sx={{ maxWidth: 440, mx: "auto", p: { xs: 3, sm: 4 } }}>
      <Typography variant="h2">{title}</Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>{text}</Typography>
      {children}
    </Card>
  );
}

/** Paso 1: pide el correo y manda el enlace. */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setDone((await authApi.requestPasswordReset(email.trim())).detail);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Recuperar contraseña" text="Escribe tu correo y te enviaremos un enlace para crear una nueva.">
      {done ? (
        <Stack gap={2}>
          <Alert severity="success">{done}</Alert>
          <Button href="/ingresar" variant="outlined" color="inherit">Volver a iniciar sesión</Button>
        </Stack>
      ) : (
        <Stack component="form" onSubmit={submit} gap={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Correo electrónico" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? "Enviando…" : "Enviar enlace"}</Button>
          <Button href="/ingresar" color="inherit">Volver</Button>
        </Stack>
      )}
    </Shell>
  );
}

/** Paso 2: el enlace del correo trae uid y token; aquí se elige la nueva contraseña. */
export function ResetPasswordForm({ uid, token }: { uid: string; token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!uid || !token) {
    return (
      <Shell title="Enlace no válido" text="Pide un nuevo enlace para recuperar tu contraseña.">
        <Button href="/recuperar" variant="contained" fullWidth>Pedir nuevo enlace</Button>
      </Shell>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setFieldError("");
    if (password !== confirm) {
      setFieldError("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    try {
      await authApi.confirmPasswordReset(uid, token, password);
      setDone(true);
    } catch (err) {
      const byField = fieldErrors(err);
      if (byField.new_password) setFieldError(byField.new_password);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Nueva contraseña" text="Elige una contraseña segura que no uses en otros sitios.">
      {done ? (
        <Stack gap={2}>
          <Alert severity="success">Contraseña actualizada. Ya puedes iniciar sesión.</Alert>
          <Button href="/ingresar" variant="contained" size="large">Iniciar sesión</Button>
        </Stack>
      ) : (
        <Stack component="form" onSubmit={submit} gap={2}>
          {error && <Alert severity="error" action={<Button href="/recuperar" color="inherit" size="small">Nuevo enlace</Button>}>{error}</Alert>}
          <TextField label="Nueva contraseña" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required error={!!fieldError} helperText={fieldError} />
          <TextField label="Repite la contraseña" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? "Guardando…" : "Guardar contraseña"}</Button>
        </Stack>
      )}
    </Shell>
  );
}
