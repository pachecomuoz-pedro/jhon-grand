"use client";

import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorLines, fieldErrors } from "@/shared/api/errors";
import { generatePassword } from "../team/MemberDialog";
import { customersApi } from "./api";
import { CreditSelect } from "./CreditSelect";

const EMPTY = { email: "", first_name: "", last_name: "", phone: "", password: "", credit_days: 0 };

/** Alta de un cliente desde el panel: queda con su cuenta lista, sin que tenga que registrarse. */
export function NewCustomerDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY); setShow(false); setProblems([]); setErrors({}); setCreated(null); setCopied(false);
  }, [open]);

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save() {
    setBusy(true); setProblems([]); setErrors({});
    try {
      const c = await customersApi.create({ ...form, email: form.email.trim() });
      setCreated({ email: c.email, password: form.password });
      onCreated();
    } catch (e) {
      setErrors(fieldErrors(e));
      setProblems(errorLines(e));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(`Correo: ${created.email}\nContraseña: ${created.password}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{created ? "Cliente agregado" : "Agregar cliente"}</DialogTitle>
      <DialogContent>
        {created ? (
          <Stack gap={2} sx={{ pt: 1 }}>
            <Alert severity="success">La cuenta ya está lista. Compártele estos datos por un medio seguro; podrá cambiar su contraseña en «Mi cuenta».</Alert>
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: "background.subtle" }}>
              <Typography variant="body2" color="text.secondary">Correo</Typography>
              <Typography sx={{ fontWeight: 600, wordBreak: "break-all" }}>{created.email}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>Contraseña inicial</Typography>
              <Typography sx={{ fontWeight: 600, fontFamily: "monospace" }}>{created.password}</Typography>
            </Box>
            <Button startIcon={<ContentCopyRounded />} onClick={copy} sx={{ alignSelf: "flex-start" }}>{copied ? "Copiado" : "Copiar datos"}</Button>
            <Typography variant="caption" color="text.secondary">Por seguridad, esta contraseña no se vuelve a mostrar.</Typography>
          </Stack>
        ) : (
          <Stack gap={2} sx={{ pt: 1 }}>
            {problems.length > 0 && <Alert severity="error">{problems.join(" ")}</Alert>}
            <TextField label="Correo" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} error={!!errors.email} helperText={errors.email} required autoFocus />
            <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
              <TextField label="Nombre(s)" value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} error={!!errors.first_name} helperText={errors.first_name} fullWidth />
              <TextField label="Apellidos" value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} error={!!errors.last_name} helperText={errors.last_name} fullWidth />
            </Stack>
            <CreditSelect value={form.credit_days} onChange={(d) => set({ credit_days: d })} />
            <TextField label="Teléfono (opcional)" value={form.phone} onChange={(e) => set({ phone: e.target.value })} error={!!errors.phone} helperText={errors.phone} />
            <Stack gap={0.5}>
              <TextField
                label="Contraseña inicial" type={show ? "text" : "password"} value={form.password} onChange={(e) => set({ password: e.target.value })}
                error={!!errors.password} helperText={errors.password} required autoComplete="new-password"
                slotProps={{ input: { endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShow((v) => !v)} aria-label={show ? "Ocultar" : "Mostrar"} edge="end">{show ? <VisibilityOff /> : <Visibility />}</IconButton>
                  </InputAdornment>
                ) } }}
              />
              <Button size="small" sx={{ alignSelf: "flex-start" }} onClick={() => { set({ password: generatePassword() }); setShow(true); }}>Generar una segura</Button>
            </Stack>
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        {created ? (
          <Button variant="contained" onClick={onClose}>Listo</Button>
        ) : (
          <>
            <Button color="inherit" onClick={onClose} disabled={busy}>Cancelar</Button>
            <Button variant="contained" onClick={save} disabled={busy}>{busy ? "Guardando…" : "Agregar cliente"}</Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
