"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";

const HEX = /^#[0-9a-fA-F]{6}$/;

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const valid = HEX.test(value);
  return (
    <Stack direction="row" gap={1.5} alignItems="center">
      <Box
        component="input" type="color" aria-label={`Elegir ${label}`} value={valid ? value : "#000000"}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value.toUpperCase())}
        sx={{ width: 48, height: 48, p: 0, border: 1, borderColor: "divider", borderRadius: 2, bgcolor: "transparent", cursor: "pointer", flexShrink: 0 }}
      />
      <TextField
        size="small" label={label} value={value} fullWidth error={!valid} helperText={valid ? " " : "Formato #RRGGBB"}
        onChange={(e) => onChange(e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`)}
        slotProps={{ htmlInput: { maxLength: 7 } }}
      />
    </Stack>
  );
}
