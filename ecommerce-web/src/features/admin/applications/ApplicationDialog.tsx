"use client";

import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import { formatDate } from "@/shared/lib/date";
import { applicationsApi, type ApplicationDetail } from "./api";

const STATUS: Record<string, { label: string; color: "warning" | "success" | "error" }> = {
  pending: { label: "Pendiente", color: "warning" }, approved: { label: "Aprobada", color: "success" }, rejected: { label: "Rechazada", color: "error" },
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography sx={{ wordBreak: "break-word" }}>{value || "—"}</Typography>
    </div>
  );
}

export function ApplicationDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const [app, setApp] = useState<ApplicationDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => { applicationsApi.detail(id).then(setApp).catch((e) => setError(errorMessage(e, "No se pudo cargar la solicitud."))); }, [id]);

  async function act(fn: () => Promise<ApplicationDetail>) {
    setBusy(true); setError("");
    try { setApp(await fn()); setRejecting(false); onChanged(); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function view(docId: number) {
    try { await applicationsApi.openDocument(id, docId); } catch { setError("No se pudo abrir el documento."); }
  }

  const a = app?.address;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{app ? app.business_name || app.name : "Solicitud"}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!app && !error && <Skeleton variant="rounded" height={260} />}
        {app && (
          <Stack gap={3}>
            <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
              <Chip label={STATUS[app.status].label} color={STATUS[app.status].color} />
              {app.status === "approved" && <Chip variant="outlined" color={app.email_verified ? "success" : "default"} label={app.email_verified ? "Correo confirmado" : "Correo sin confirmar"} />}
              {app.submitted_at && <Typography variant="body2" color="text.secondary">Enviada el {formatDate(app.submitted_at)}</Typography>}
              {app.reviewed_by && <Typography variant="body2" color="text.secondary">· Revisó {app.reviewed_by}</Typography>}
            </Stack>
            {app.status === "rejected" && <Alert severity="warning"><strong>Motivo enviado al cliente:</strong> {app.rejection_reason}</Alert>}

            <div>
              <Typography variant="h3" component="h2" sx={{ fontSize: "1.1rem", mb: 1 }}>Datos</Typography>
              <Stack sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                <Field label="Razón social" value={app.business_name} />
                <Field label="RFC" value={app.tax_id} />
                <Field label="Tipo de establecimiento" value={app.establishment_type} />
                <Field label="Contacto" value={app.name} />
                <Field label="Correo" value={app.email} />
                <Field label="Teléfono" value={app.phone} />
                <Field label="Dirección de entrega" value={a ? `${a.street} ${a.exterior_number}${a.interior_number ? ` int. ${a.interior_number}` : ""}, ${a.neighborhood}, ${a.city}, ${a.state}, CP ${a.postal_code}` : ""} />
                {a?.references && <Field label="Referencias" value={a.references} />}
              </Stack>
            </div>

            <div>
              <Typography variant="h3" component="h2" sx={{ fontSize: "1.1rem", mb: 1 }}>Documentos</Typography>
              <Stack gap={1}>
                {app.documents.map((d) => (
                  <Stack key={d.id} direction="row" alignItems="center" gap={1.5} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.25 }}>
                    <DescriptionOutlined color="action" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 700 }}>{d.label}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ wordBreak: "break-all" }}>{d.original_name} · {(d.size / 1024).toFixed(0)} KB</Typography>
                    </div>
                    <Button size="small" variant="outlined" onClick={() => view(d.id)}>Ver</Button>
                  </Stack>
                ))}
              </Stack>
            </div>

            {rejecting && (
              <TextField
                label="Motivo del rechazo (se envía al cliente por correo)" value={reason} onChange={(e) => setReason(e.target.value)}
                multiline minRows={3} required autoFocus helperText="Sé específico: qué documento o dato debe corregir."
              />
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">Cerrar</Button>
        {app && app.status !== "approved" && !rejecting && (
          <>
            {app.status === "pending" && <Button color="error" onClick={() => setRejecting(true)} disabled={busy}>Rechazar</Button>}
            <Button variant="contained" color="success" disabled={busy} onClick={() => act(() => applicationsApi.approve(id))}>Aprobar y avisar</Button>
          </>
        )}
        {rejecting && (
          <>
            <Button onClick={() => setRejecting(false)} color="inherit">Cancelar</Button>
            <Button variant="contained" color="error" disabled={busy || !reason.trim()} onClick={() => act(() => applicationsApi.reject(id, reason))}>Rechazar y avisar</Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
