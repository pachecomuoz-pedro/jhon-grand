"use client";

import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";

export const CREDIT_OPTIONS = [
  { value: 0, label: "Sin crédito" },
  { value: 15, label: "Hasta 15 días" },
  { value: 30, label: "Hasta 30 días (15 o 30)" },
  { value: 60, label: "Hasta 60 días (15, 30 o 60)" },
];

/** Plazo máximo de crédito que el administrador autoriza a un cliente. */
export function CreditSelect({ value, onChange, disabled, fullWidth = true }: { value: number; onChange: (days: number) => void; disabled?: boolean; fullWidth?: boolean }) {
  return (
    <TextField select size="small" label="Crédito autorizado" value={value} disabled={disabled} fullWidth={fullWidth}
      onChange={(e) => onChange(Number(e.target.value))} sx={{ minWidth: 230 }}
      helperText="El cliente escoge entre los plazos hasta su máximo.">
      {CREDIT_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
    </TextField>
  );
}
