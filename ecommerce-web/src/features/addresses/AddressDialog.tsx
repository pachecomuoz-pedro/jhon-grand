"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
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

  // Cada vez que se abre: datos de la dirección a editar, o formulario nuevo con los datos del usuario.
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setError("");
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

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError("");
    try {
      const data = { ...form, country: "MX" };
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
