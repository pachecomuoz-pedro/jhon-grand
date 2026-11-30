"use client";

import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorLines, fieldErrors } from "@/shared/api/errors";
import { teamApi } from "./api";
import { ROLE_INFO, type TeamMember } from "./types";

/** Contraseña aleatoria legible (sin letras que se confunden). */
export function generatePassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

interface Props {
  open: boolean;
  member: TeamMember | null; // null = alta
  isSelf: boolean;
  onClose: () => void;
  onSaved: (member: TeamMember) => void;
}

export function MemberDialog({ open, member, isSelf, onClose, onSaved }: Props) {
  const [form, setForm] = useState({ email: "", first_name: "", last_name: "", phone: "", role: ROLE_INFO[2].name, password: "", is_active: true });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setForm({
      email: member?.email ?? "", first_name: member?.first_name ?? "", last_name: member?.last_name ?? "", phone: member?.phone ?? "",
      role: member?.role ?? ROLE_INFO[2].name, password: "", is_active: member?.is_active ?? true,
    });
    setShow(false); setProblems([]); setErrors({});
  }, [open, member]);

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const description = ROLE_INFO.find((r) => r.name === form.role)?.description;

  async function save() {
    setBusy(true); setProblems([]); setErrors({});
    try {
      const { email, password, is_active, ...rest } = form;
      const saved = member
        ? await teamApi.update(member.id, { ...rest, is_active })
        : await teamApi.create({ ...rest, email: email.trim(), password, is_active });
      onSaved(saved);
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      setProblems(errorLines(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{member ? "Editar integrante" : "Nuevo integrante"}</DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ pt: 1 }}>
          {problems.length > 0 && <Alert severity="error">{problems.join(" ")}</Alert>}
          <TextField label="Correo" type="email" value={form.email} disabled={!!member} onChange={(e) => set({ email: e.target.value })} error={!!errors.email} helperText={errors.email} required />
          <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
            <TextField label="Nombre(s)" value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} fullWidth />
            <TextField label="Apellidos" value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} fullWidth />
          </Stack>
          <TextField label="Teléfono" value={form.phone} onChange={(e) => set({ phone: e.target.value })} error={!!errors.phone} helperText={errors.phone} />
          <TextField select label="Rol" value={form.role} disabled={isSelf} onChange={(e) => set({ role: e.target.value })} helperText={isSelf ? "No puedes cambiar tu propio rol." : description}>
            {ROLE_INFO.map((r) => <MenuItem key={r.name} value={r.name}>{r.name}</MenuItem>)}
          </TextField>
          {!member && (
            <Stack gap={0.5}>
              <TextField
                label="Contraseña inicial" type={show ? "text" : "password"} value={form.password} onChange={(e) => set({ password: e.target.value })}
                error={!!errors.password} helperText={errors.password} required autoComplete="new-password"
                slotProps={{ input: { endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShow((s) => !s)} aria-label={show ? "Ocultar" : "Mostrar"} edge="end">{show ? <VisibilityOff /> : <Visibility />}</IconButton>
                  </InputAdornment>
                ) } }}
              />
              <Button size="small" sx={{ alignSelf: "flex-start" }} onClick={() => { set({ password: generatePassword() }); setShow(true); }}>Generar una segura</Button>
              <Typography variant="caption" color="text.secondary">Compártesela a la persona por un medio seguro; podrá cambiarla en «Mi cuenta».</Typography>
            </Stack>
          )}
          {member && (
            <FormControlLabel control={<Switch checked={form.is_active} disabled={isSelf} onChange={(e) => set({ is_active: e.target.checked })} />} label={isSelf ? "Activo (no puedes desactivarte)" : "Activo (puede entrar al panel)"} />
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button variant="contained" onClick={save} disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
      </DialogActions>
    </Dialog>
  );
}
