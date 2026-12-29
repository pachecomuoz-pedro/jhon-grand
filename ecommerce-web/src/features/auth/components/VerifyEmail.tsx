"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import { authApi } from "../api";
import { useAuth } from "../AuthProvider";

/** /verificar-correo?token=… — el enlace del correo de aprobación confirma el correo del cliente. */
export function VerifyEmail({ token }: { token: string }) {
  const { status, user, setUser } = useAuth();
  const [state, setState] = useState<"loading" | "ok" | "error">(token ? "loading" : "error");
  const [message, setMessage] = useState(token ? "" : "El enlace no es válido.");

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    authApi.verifyEmail(token)
      .then((r) => { if (!cancelled) { setState("ok"); setMessage(r.detail); } })
      .catch((e) => { if (!cancelled) { setState("error"); setMessage(errorMessage(e, "No se pudo confirmar el correo.")); } });
    return () => { cancelled = true; };
  }, [token]);

  // Si ya hay sesión, refresca el estado de la cuenta para que se habilite la compra.
  useEffect(() => {
    if (state === "ok" && status === "authenticated" && user && !user.account?.can_buy) authApi.me().then(setUser).catch(() => {});
  }, [state, status, user, setUser]);

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 4, md: 8 }, textAlign: "center" }}>
      <Typography variant="h1" sx={{ mb: 3 }}>Confirmación de correo</Typography>
      {state === "loading" && <CircularProgress aria-label="Confirmando" />}
      {state === "ok" && <Alert severity="success" sx={{ textAlign: "left" }}>{message}</Alert>}
      {state === "error" && <Alert severity="error" sx={{ textAlign: "left" }}>{message}</Alert>}
      {state !== "loading" && <Button href={state === "ok" ? "/" : "/ingresar"} variant="contained" sx={{ mt: 3 }}>{state === "ok" ? "Ir a la tienda" : "Iniciar sesión"}</Button>}
    </Container>
  );
}
