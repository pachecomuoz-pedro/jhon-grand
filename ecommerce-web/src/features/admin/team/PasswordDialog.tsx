"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorLines } from "@/shared/api/errors";
import { teamApi } from "./api";
import { generatePassword } from "./MemberDialog";
import type { TeamMember } from "./types";

export function PasswordDialog({ member, onClose }: { member: TeamMember | null; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  useEffect(() => { if (member) { setPassword(""); setDone(false); setProblems([]); } }, [member]);

  async function save() {
    if (!member) return;
    setBusy(true); setProblems([]);
    try {
      await teamApi.setPassword(member.id, password);
      setDone(true);
    } catch (e) {
      setProblems(errorLines(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!member} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>Nueva contraseña</DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ pt: 1 }}>
          <Typography color="text.secondary">Para {member?.email}. Se cerrarán sus sesiones abiertas.</Typography>
          {problems.length > 0 && <Alert severity="error">{problems.join(" ")}</Alert>}
          {done ? <Alert severity="success">Contraseña cambiada: {password}. Compártesela por un medio seguro.</Alert> : (
            <>
              <TextField label="Contraseña nueva" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
              <Button size="small" sx={{ alignSelf: "flex-start" }} onClick={() => setPassword(generatePassword())}>Generar una segura</Button>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button color="inherit" onClick={onClose}>{done ? "Cerrar" : "Cancelar"}</Button>
        {!done && <Button variant="contained" onClick={save} disabled={busy || !password}>{busy ? "Guardando…" : "Cambiar"}</Button>}
      </DialogActions>
    </Dialog>
  );
}
