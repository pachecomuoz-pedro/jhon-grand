"use client";

import CheckCircleOutline from "@mui/icons-material/CheckCircleOutline";
import UploadFileOutlined from "@mui/icons-material/UploadFileOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRef, type ChangeEvent } from "react";

export const MAX_DOC_MB = 5;

export const DOC_GROUPS: { title: string; docs: { key: string; label: string }[] }[] = [
  {
    title: "Documentos fiscales",
    docs: [
      { key: "constancia_fiscal", label: "Constancia de situación fiscal" },
      { key: "comprobante_domicilio", label: "Comprobante de domicilio" },
      { key: "identificacion", label: "Identificación oficial" },
    ],
  },
  {
    title: "Documentos sanitarios",
    docs: [
      { key: "aviso_apertura", label: "Aviso de apertura" },
      { key: "aviso_funcionamiento", label: "Aviso de funcionamiento o licencia sanitaria" },
    ],
  },
];
export const DOC_KEYS = DOC_GROUPS.flatMap((g) => g.docs.map((d) => d.key));

export const ESTABLISHMENTS = [
  ["farmacia", "Farmacia"], ["hospital", "Hospital o clínica"], ["consultorio", "Consultorio"],
  ["laboratorio", "Laboratorio"], ["distribuidor", "Distribuidor"], ["otro", "Otro"],
];

export const ADDRESS_KEYS = ["street", "exterior_number", "interior_number", "neighborhood", "city", "state", "postal_code", "references"] as const;

export interface BusinessValues {
  business_name: string; tax_id: string; establishment_type: string;
  street: string; exterior_number: string; interior_number: string; neighborhood: string;
  city: string; state: string; postal_code: string; references: string;
}
export const EMPTY_BUSINESS: BusinessValues = {
  business_name: "", tax_id: "", establishment_type: "", street: "", exterior_number: "", interior_number: "",
  neighborhood: "", city: "", state: "", postal_code: "", references: "",
};
export type Files = Record<string, File | null>;
export type Errors = Record<string, string>;

/** Arma el multipart: datos de texto + los archivos elegidos. */
export function buildApplicationForm(base: Record<string, string>, business: BusinessValues, files: Files, withAddress: boolean): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...base, ...business })) {
    if (!withAddress && (ADDRESS_KEYS as readonly string[]).includes(k)) continue;
    if (v !== "") fd.append(k, v);
  }
  for (const [k, f] of Object.entries(files)) if (f) fd.append(k, f);
  return fd;
}

/** Revisa en el navegador lo evidente (el servidor vuelve a validar todo, incluido el contenido real del archivo). */
export function checkFile(file: File): string {
  if (file.size > MAX_DOC_MB * 1024 * 1024) return `Pesa más de ${MAX_DOC_MB} MB.`;
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return "Sube un PDF, JPG o PNG.";
  return "";
}

export function BusinessSection({ values, onChange, errors }: { values: BusinessValues; onChange: (v: BusinessValues) => void; errors: Errors }) {
  const set = (k: keyof BusinessValues) => (e: ChangeEvent<HTMLInputElement>) => onChange({ ...values, [k]: e.target.value });
  return (
    <Stack gap={2}>
      <Typography variant="h3" component="h2" sx={{ fontSize: "1.1rem" }}>Datos del negocio</Typography>
      <TextField label="Razón social" value={values.business_name} onChange={set("business_name")} required error={!!errors.business_name} helperText={errors.business_name} autoComplete="organization" />
      <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
        <TextField label="RFC" value={values.tax_id} onChange={(e) => onChange({ ...values, tax_id: e.target.value.toUpperCase() })} required fullWidth error={!!errors.tax_id} helperText={errors.tax_id} slotProps={{ htmlInput: { maxLength: 13 } }} />
        <TextField select label="Tipo de negocio" value={values.establishment_type} onChange={set("establishment_type")} required fullWidth error={!!errors.establishment_type} helperText={errors.establishment_type}>
          {ESTABLISHMENTS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
        </TextField>
      </Stack>
    </Stack>
  );
}

export function AddressSection({ values, onChange, errors }: { values: BusinessValues; onChange: (v: BusinessValues) => void; errors: Errors }) {
  const f = (k: keyof BusinessValues, label: string, required = true) => (
    <TextField label={label} value={values[k]} onChange={(e) => onChange({ ...values, [k]: e.target.value })} required={required} error={!!errors[k]} helperText={errors[k]} fullWidth />
  );
  return (
    <Stack gap={2}>
      <Typography variant="h3" component="h2" sx={{ fontSize: "1.1rem" }}>Dirección de entrega</Typography>
      {f("street", "Calle")}
      <Stack direction={{ xs: "column", sm: "row" }} gap={2}>{f("exterior_number", "Número exterior")}{f("interior_number", "Número interior", false)}</Stack>
      <Stack direction={{ xs: "column", sm: "row" }} gap={2}>{f("neighborhood", "Colonia")}{f("postal_code", "Código postal")}</Stack>
      <Stack direction={{ xs: "column", sm: "row" }} gap={2}>{f("city", "Ciudad o municipio")}{f("state", "Estado")}</Stack>
      {f("references", "Referencias (opcional)", false)}
    </Stack>
  );
}

function FileRow({ label, file, existing, error, onPick }: { label: string; file: File | null; existing?: boolean; error?: string; onPick: (f: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const done = !!file || existing;
  return (
    <Box sx={{ border: 1, borderColor: error ? "error.main" : "divider", borderRadius: 2, p: 1.5, display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
      {done ? <CheckCircleOutline color="success" /> : <UploadFileOutlined color="action" />}
      <Box sx={{ flex: 1, minWidth: 180 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>{label}</Typography>
        <Typography variant="caption" color={error ? "error" : "text.secondary"} sx={{ wordBreak: "break-all" }}>
          {error || (file ? file.name : existing ? "Ya subido. Elige otro solo si quieres reemplazarlo." : `PDF, JPG o PNG · máx. ${MAX_DOC_MB} MB`)}
        </Typography>
      </Box>
      <input ref={input} type="file" hidden accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => { onPick(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      <Button size="small" variant={done ? "outlined" : "contained"} onClick={() => input.current?.click()}>{file ? "Cambiar" : done ? "Reemplazar" : "Subir"}</Button>
    </Box>
  );
}

export function DocumentsSection({ files, onChange, errors, existing = [] }: { files: Files; onChange: (f: Files) => void; errors: Errors; existing?: string[] }) {
  return (
    <Stack gap={2}>
      {DOC_GROUPS.map((g) => (
        <Stack key={g.title} gap={1.25}>
          <Typography variant="h3" component="h2" sx={{ fontSize: "1.1rem" }}>{g.title}</Typography>
          {g.docs.map((d) => (
            <FileRow
              key={d.key} label={d.label} file={files[d.key] ?? null} existing={existing.includes(d.key)} error={errors[d.key]}
              onPick={(f) => onChange({ ...files, [d.key]: f })}
            />
          ))}
        </Stack>
      ))}
    </Stack>
  );
}

/** Errores del navegador por archivo (tipo y tamaño). Vacío = todo bien. */
export function localFileErrors(files: Files, existing: string[] = []): Errors {
  const out: Errors = {};
  for (const k of DOC_KEYS) {
    const f = files[k];
    if (f) { const m = checkFile(f); if (m) out[k] = m; }
    else if (!existing.includes(k)) out[k] = "Sube este documento.";
  }
  return out;
}
