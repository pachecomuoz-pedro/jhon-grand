"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { errorMessage, fieldErrors } from "@/shared/api/errors";
import { addressesApi } from "./api";
import { mapsUrl } from "./format";
import type { Address, AddressFields } from "./types";

type Form = Omit<AddressFields, "country">;

const EMPTY: Form = {
  label: "Casa", recipient_name: "", phone: "", street: "", exterior_number: "", interior_number: "",
  neighborhood: "", city: "", state: "", postal_code: "", references: "",
};

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: (address: Address) => void;
  /** Si viene, se edita; si no, se crea. */
  address?: Address | null;
}

export function AddressDialog({ open, onClose, onSaved, address }: Props) {
  const { user } = useAuth();
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Ubicación tomada de un enlace de Google Maps (se guarda junto con la dirección).
  const [coords, setCoords] = useState<{ latitude: string; longitude: string } | null>(null);
  const [link, setLink] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [linkNote, setLinkNote] = useState("");

  // Cada vez que se abre: datos de la dirección a editar, o formulario nuevo con los datos del usuario.
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setError("");
    setLink(""); setLinkError(""); setLinkNote("");
    setCoords(address?.latitude && address?.longitude ? { latitude: address.latitude, longitude: address.longitude } : null);
    if (address) {
      const { id: _id, latitude: _lat, longitude: _lng, is_default: _def, country: _c, ...rest } = address;
      setForm(rest);
    } else {
      setForm({ ...EMPTY, recipient_name: [user?.first_name, user?.last_name].filter(Boolean).join(" "), phone: user?.phone ?? "" });
    }
  }, [open, address, user]);

  const set = (key: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const field = (key: keyof Form, label: string, props: Record<string, unknown> = {}) => (
    <TextField label={label} value={form[key]} onChange={set(key)} error={!!errors[key]} helperText={errors[key]} fullWidth {...props} />
  );

  async function useLink() {
    setLinkBusy(true); setLinkError(""); setLinkNote("");
    try {
      const loc = await addressesApi.locate(link.trim());
      setCoords({ latitude: loc.latitude, longitude: loc.longitude });
      const found = Object.entries(loc.address ?? {}).filter(([, v]) => !!v);
      setForm((f) => ({ ...f, ...Object.fromEntries(found) }));
      setLinkNote(
        found.length
          ? "Ubicación tomada del mapa y datos propuestos. Revisa calle, número, colonia y código postal, y corrige lo que haga falta."
          : `Ubicación guardada${loc.place_text ? ` (${loc.place_text})` : ""}. Completa la calle, el número y la colonia.`,
      );
    } catch (err) {
      setLinkError(errorMessage(err));
    } finally {
      setLinkBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError("");
    try {
      const data = { ...form, country: "MX", latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null };
      onSaved(address ? await addressesApi.update(address.id, data) : await addressesApi.create(data));
      onClose();
    } catch (err) {
      const byField = fieldErrors(err);
      setErrors(byField);
      if (!Object.keys(byField).length) setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit}>
        <DialogTitle>{address ? "Editar dirección" : "Nueva dirección"}</DialogTitle>
        <DialogContent>
          <Stack gap={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <Stack gap={1}>
              <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
                <TextField
                  label="Enlace de Google Maps (opcional)" value={link} onChange={(e) => setLink(e.target.value)} fullWidth size="small"
                  placeholder="https://maps.app.goo.gl/…" error={!!linkError} helperText={linkError || "En Google Maps toca «Compartir» y copia el enlace. Llenamos la dirección por ti."}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (link.trim() && !linkBusy) void useLink(); } }}
                />
                <Button variant="outlined" onClick={useLink} disabled={!link.trim() || linkBusy} sx={{ whiteSpace: "nowrap", alignSelf: { sm: "flex-start" }, height: 40 }}>
                  {linkBusy ? "Buscando…" : "Usar enlace"}
                </Button>
              </Stack>
              {linkNote && <Alert severity="success">{linkNote}</Alert>}
              {coords && !linkNote && <Alert severity="info">Esta dirección tiene ubicación guardada en el mapa.</Alert>}
              {coords && (
                <Stack direction="row" gap={2}>
                  <Link href={mapsUrl(coords) ?? "#"} target="_blank" rel="noopener noreferrer" variant="body2">Ver ubicación en Google Maps</Link>
                  <Link component="button" type="button" variant="body2" color="text.secondary" onClick={() => { setCoords(null); setLinkNote(""); }}>Quitar ubicación</Link>
                </Stack>
              )}
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
              {field("label", "Nombre de la dirección", { required: true, placeholder: "Casa, Trabajo…" })}
              {field("phone", "Teléfono de contacto", { required: true, type: "tel" })}
            </Stack>
            {field("recipient_name", "Quién recibe", { required: true })}
            <Stack direction="row" gap={2}>
              {field("street", "Calle", { required: true })}
              {field("exterior_number", "Núm. ext.", { required: true, sx: { maxWidth: 120 } })}
              {field("interior_number", "Int.", { sx: { maxWidth: 100 } })}
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
              {field("neighborhood", "Colonia", { required: true })}
              {field("postal_code", "Código postal", { required: true, slotProps: { htmlInput: { inputMode: "numeric", maxLength: 5 } } })}
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
              {field("city", "Ciudad o municipio", { required: true })}
              {field("state", "Estado", { required: true })}
            </Stack>
            {field("references", "Referencias (opcional)", { placeholder: "Entre calles, color de la casa…" })}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={busy}>{busy ? "Guardando…" : "Guardar dirección"}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
