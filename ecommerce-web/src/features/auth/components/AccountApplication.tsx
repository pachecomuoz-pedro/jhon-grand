"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState, type FormEvent } from "react";
import { errorMessage, fieldErrors } from "@/shared/api/errors";
import { authApi } from "../api";
import { useAuth } from "../AuthProvider";
import { AddressSection, BusinessSection, DocumentsSection, EMPTY_BUSINESS, buildApplicationForm, localFileErrors, type BusinessValues, type Errors, type Files } from "./application";
import { RequireAuth } from "./RequireAuth";

/** /solicitud: estado de la solicitud y, si fue rechazada (o falta), reenvío de datos y documentos. */
export function AccountApplication() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}

function Inner() {
  const { user, setUser } = useAuth();
  const account = user?.account;
  const [business, setBusiness] = useState<BusinessValues>(EMPTY_BUSINESS);
  const [files, setFiles] = useState<Files>({});
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (!account) return <Container sx={{ py: 6 }}><Alert severity="info">Esta página es para cuentas de cliente.</Alert></Container>;
  if (account.status === "approved") {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Typography variant="h1" sx={{ mb: 2 }}>Tu cuenta está aprobada</Typography>
        <Alert severity={account.email_verified ? "success" : "info"}>
          {account.email_verified ? "Ya puedes comprar." : "Falta confirmar tu correo con el enlace que te enviamos."}
        </Alert>
        {!account.email_verified && <ResendButton />}
      </Container>
    );
  }
  if (account.status === "pending" && account.has_documents) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Typography variant="h1" sx={{ mb: 2 }}>{sent ? "Solicitud enviada" : "Tu solicitud está en revisión"}</Typography>
        <Alert severity="info">Nuestro equipo está analizando tu perfil. Te avisaremos por correo cuando esté aprobada. Mientras tanto puedes explorar el catálogo.</Alert>
        <Button href="/" sx={{ mt: 2 }}>Ir al inicio</Button>
      </Container>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local = localFileErrors(files, []);
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true); setError("");
    try {
      setUser(await authApi.submitApplication(buildApplicationForm({}, business, files, false)));
      setSent(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      const byField = fieldErrors(err);
      setErrors(byField);
      if (!Object.keys(byField).length) setError(errorMessage(err));
    } finally { setBusy(false); }
  }

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 3, md: 6 } }}>
      <Typography variant="h1" sx={{ mb: 2 }}>{account.status === "rejected" ? "Corrige tu solicitud" : "Completa tu solicitud"}</Typography>
      {account.status === "rejected" && <Alert severity="warning" sx={{ mb: 2 }}><strong>Motivo:</strong> {account.rejection_reason}</Alert>}
      <Stack component="form" onSubmit={submit} gap={3}>
        {error && <Alert severity="error">{error}</Alert>}
        <BusinessSection values={business} onChange={setBusiness} errors={errors} />
        <DocumentsSection files={files} onChange={setFiles} errors={errors} />
        <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? "Enviando…" : "Enviar solicitud"}</Button>
      </Stack>
    </Container>
  );
}

function ResendButton() {
  const [msg, setMsg] = useState("");
  return (
    <Stack gap={1} sx={{ mt: 2 }}>
      <Button variant="outlined" onClick={() => authApi.resendVerification().then((r) => setMsg(r.detail)).catch((e) => setMsg(errorMessage(e)))} sx={{ alignSelf: "flex-start" }}>Reenviar correo de confirmación</Button>
      {msg && <Typography variant="body2" color="text.secondary">{msg}</Typography>}
    </Stack>
  );
}
