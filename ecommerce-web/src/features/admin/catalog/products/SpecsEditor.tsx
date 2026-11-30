"use client";

import AddIcon from "@mui/icons-material/Add";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { newKey, type SpecRow } from "./form";

/** Características informativas (Material, Garantía…): pares nombre / valor. */
export function SpecsEditor({ specs, onChange }: { specs: SpecRow[]; onChange: (next: SpecRow[]) => void }) {
  const update = (key: string, patch: Partial<SpecRow>) => onChange(specs.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  return (
    <Stack gap={1.5}>
      {specs.map((s) => (
        <Stack key={s.key} direction="row" gap={1.5}>
          <TextField size="small" label="Nombre" placeholder="Material" value={s.name} onChange={(e) => update(s.key, { name: e.target.value })} sx={{ flex: 1 }} />
          <TextField size="small" label="Valor" placeholder="Algodón" value={s.value} onChange={(e) => update(s.key, { value: e.target.value })} sx={{ flex: 2 }} />
          <IconButton onClick={() => onChange(specs.filter((x) => x.key !== s.key))} aria-label="Quitar característica"><DeleteOutline /></IconButton>
        </Stack>
      ))}
      <Button startIcon={<AddIcon />} color="inherit" onClick={() => onChange([...specs, { key: newKey(), name: "", value: "" }])} sx={{ alignSelf: "flex-start" }}>
        Agregar característica
      </Button>
    </Stack>
  );
}
