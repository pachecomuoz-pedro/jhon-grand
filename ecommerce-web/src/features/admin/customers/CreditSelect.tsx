"use client";

import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";

export const CREDIT_OPTIONS = [
  { value: 0, label: "Sin crédito" },
  { value: 15, label: "15 días" },
  { value: 30, label: "30 días" },
  { value: 60, label: "60 días" },
];

/** Plazo de crédito exacto que el administrador autoriza a un cliente. */
export function CreditSelect({ value, onChange, disabled, fullWidth = true }: { value: number; onChange: (days: number) => void; disabled?: boolean; fullWidth?: boolean }) {
  return (
    <TextField select size="small" label="Crédito autorizado" value={value} disabled={disabled} fullWidth={fullWidth}
      onChange={(e) => onChange(Number(e.target.value))} sx={{ minWidth: 230 }}
      helperText="El cliente solo podrá pagar a este plazo.">
      {CREDIT_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
    </TextField>
  );
}
