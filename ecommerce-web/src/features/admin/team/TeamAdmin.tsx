"use client";

import AddIcon from "@mui/icons-material/Add";
import EditOutlined from "@mui/icons-material/EditOutlined";
import LockResetOutlined from "@mui/icons-material/LockResetOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { errorMessage } from "@/shared/api/errors";
import { formatDate } from "@/shared/lib/date";
import { teamApi } from "./api";
import { MemberDialog } from "./MemberDialog";
import { PasswordDialog } from "./PasswordDialog";
import { ROLE_INFO, type TeamMember } from "./types";

export function TeamAdmin() {
  const { user } = useAuth();
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [dialog, setDialog] = useState(false);
  const [pwFor, setPwFor] = useState<TeamMember | null>(null);

  useEffect(() => { teamApi.list().then(setMembers).catch((e) => setError(errorMessage(e))); }, []);

  const upsert = (m: TeamMember) =>
    setMembers((list) => (list ?? []).some((x) => x.id === m.id) ? list!.map((x) => (x.id === m.id ? m : x)) : [...(list ?? []), m]);

  return (
    <Stack gap={3} sx={{ maxWidth: 1000 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
        <Box>
          <Typography variant="h2">Equipo</Typography>
          <Typography color="text.secondary">Quién entra al panel y qué puede hacer.</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setEditing(null); setDialog(true); }}>Nuevo integrante</Button>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" } }}>
        {ROLE_INFO.map((r) => (
          <Card key={r.name} sx={{ p: 2 }}>
            <Typography sx={{ fontWeight: 700 }}>{r.name}</Typography>
            <Typography variant="body2" color="text.secondary">{r.description}</Typography>
          </Card>
        ))}
      </Box>

      {members === null && !error ? <Skeleton variant="rounded" height={200} /> : (
        <TableContainer component={Card}>
          <Table size="small" sx={{ minWidth: 640 }}>
            <TableHead>
              <TableRow><TableCell>Persona</TableCell><TableCell>Rol</TableCell><TableCell>Último acceso</TableCell><TableCell>Estado</TableCell><TableCell /></TableRow>
            </TableHead>
            <TableBody>
              {(members ?? []).map((m) => {
                const self = m.id === user?.id;
                const name = [m.first_name, m.last_name].filter(Boolean).join(" ");
                return (
                  <TableRow key={m.id} sx={{ opacity: m.is_active ? 1 : 0.6 }}>
                    <TableCell>
                      <Typography sx={{ fontWeight: 600 }}>{name || m.email}{self && <Chip size="small" label="Tú" sx={{ ml: 1 }} />}</Typography>
                      {name && <Typography variant="caption" color="text.secondary">{m.email}</Typography>}
                    </TableCell>
                    <TableCell>{m.role}</TableCell>
                    <TableCell>{m.last_login ? formatDate(m.last_login) : "Nunca"}</TableCell>
                    <TableCell><Chip size="small" label={m.is_active ? "Activo" : "Inactivo"} color={m.is_active ? "success" : "default"} variant="outlined" /></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <IconButton aria-label="Cambiar contraseña" onClick={() => setPwFor(m)}><LockResetOutlined /></IconButton>
                      <IconButton aria-label="Editar" onClick={() => { setEditing(m); setDialog(true); }}><EditOutlined /></IconButton>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <MemberDialog open={dialog} member={editing} isSelf={!!editing && editing.id === user?.id} onClose={() => setDialog(false)} onSaved={upsert} />
      <PasswordDialog member={pwFor} onClose={() => setPwFor(null)} />
    </Stack>
  );
}
