"use client";

import Add from "@mui/icons-material/Add";
import Remove from "@mui/icons-material/Remove";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import Stack from "@mui/material/Stack";
import { useEffect, useState } from "react";

interface Props {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  size?: "small" | "medium";
  fullWidth?: boolean;
}

/**
 * Cantidad con − / + y número editable: para pedidos grandes se escribe la cifra en vez de dar muchos clics.
 * Mientras se escribe no se valida; al salir del campo o con Enter se ajusta al rango y se avisa el cambio.
 */
export function QuantityField({ value, onChange, min = 1, max = 999, disabled, size = "medium", fullWidth }: Props) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  function commit() {
    const n = parseInt(draft, 10);
    const next = Number.isFinite(n) ? clamp(n) : value;
    setDraft(String(next));
    if (next !== value) onChange(next);
  }

  const small = size === "small";
  return (
    <Stack
      direction="row" alignItems="center"
      sx={{ border: 1, borderColor: "divider", borderRadius: 3, justifyContent: "space-between", alignSelf: fullWidth ? { xs: "stretch", sm: "auto" } : undefined }}
    >
      <IconButton size={size} disabled={disabled || value <= min} onClick={() => onChange(clamp(value - 1))} aria-label="Menos">
        <Remove fontSize={small ? "small" : "medium"} />
      </IconButton>
      <InputBase
        value={draft} disabled={disabled}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, String(max).length))}
        onBlur={commit}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); (e.target as HTMLInputElement).blur(); } }}
        inputProps={{ inputMode: "numeric", pattern: "[0-9]*", "aria-label": "Cantidad", style: { textAlign: "center", fontWeight: 700, width: small ? 44 : 56, padding: small ? "4px 0" : "8px 0" } }}
      />
      <IconButton size={size} disabled={disabled || value >= max} onClick={() => onChange(clamp(value + 1))} aria-label="Más">
        <Add fontSize={small ? "small" : "medium"} />
      </IconButton>
    </Stack>
  );
}
