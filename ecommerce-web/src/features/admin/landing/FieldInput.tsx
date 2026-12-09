"use client";

import AddOutlined from "@mui/icons-material/AddOutlined";
import ArrowDownwardRounded from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRounded from "@mui/icons-material/ArrowUpwardRounded";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { MediaField } from "./MediaField";
import type { Data, MediaValue, SchemaField } from "./types";

/** Valor vacío de un campo (para elementos nuevos de una lista). */
function emptyOf(f: SchemaField): unknown {
  if (f.type === "list") return [];
  if (f.type === "image" || f.type === "video") return null;
  if (f.type === "select") return f.options?.[0]?.value ?? "";
  return "";
}

export function emptyItem(fields: SchemaField[]): Data {
  return Object.fromEntries(fields.map((f) => [f.name, emptyOf(f)]));
}

/** Dibuja el control de un campo según su tipo (el esquema viene del servidor). */
export function FieldInput({ field, value, onChange }: { field: SchemaField; value: unknown; onChange: (v: unknown) => void }) {
  switch (field.type) {
    case "text":
    case "link":
      return (
        <TextField label={field.label} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} fullWidth size="small"
          helperText={`${field.help ? field.help + " " : ""}${((value as string) ?? "").length}/${field.max_length}`} slotProps={{ htmlInput: { maxLength: field.max_length } }} />
      );
    case "textarea":
      return (
        <TextField label={field.label} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} fullWidth multiline minRows={2}
          helperText={`${field.help ? field.help + " " : ""}${((value as string) ?? "").length}/${field.max_length}`} slotProps={{ htmlInput: { maxLength: field.max_length } }} />
      );
    case "select":
      return (
        <TextField select label={field.label} value={(value as string) || field.options?.[0]?.value || ""} onChange={(e) => onChange(e.target.value)} fullWidth size="small">
          {field.options?.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
        </TextField>
      );
    case "image":
    case "video":
      return <MediaField field={field} value={(value as MediaValue | null) ?? null} onChange={onChange} />;
    case "list":
      return <ListInput field={field} items={(value as Data[]) ?? []} onChange={onChange} />;
  }
}

function ListInput({ field, items, onChange }: { field: SchemaField; items: Data[]; onChange: (v: Data[]) => void }) {
  const label = field.item_label ?? "Elemento";
  const max = field.max_items ?? 10;
  const move = (i: number, d: number) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <Stack gap={1.5}>
      <Typography variant="subtitle2">{field.label} <Typography component="span" variant="caption" color="text.secondary">({items.length}/{max})</Typography></Typography>
      {items.map((item, i) => (
        <Box key={i} sx={{ p: 2, border: 1, borderColor: "divider", borderRadius: 2, bgcolor: "background.subtle" }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
            <Typography variant="subtitle2" color="text.secondary">{label} {i + 1}</Typography>
            <Stack direction="row">
              <IconButton size="small" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUpwardRounded fontSize="small" /></IconButton>
              <IconButton size="small" aria-label="Bajar" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDownwardRounded fontSize="small" /></IconButton>
              <IconButton size="small" aria-label="Eliminar" onClick={() => onChange(items.filter((_, j) => j !== i))}><DeleteOutline fontSize="small" /></IconButton>
            </Stack>
          </Stack>
          <Stack gap={2}>
            {field.fields?.map((f) => (
              <FieldInput key={f.name} field={f} value={item[f.name]} onChange={(v) => onChange(items.map((it, j) => (j === i ? { ...it, [f.name]: v } : it)))} />
            ))}
          </Stack>
        </Box>
      ))}
      <Box>
        <Button size="small" variant="outlined" color="inherit" startIcon={<AddOutlined />} disabled={items.length >= max} onClick={() => onChange([...items, emptyItem(field.fields ?? [])])}>
          Agregar {label.toLowerCase()}
        </Button>
      </Box>
    </Stack>
  );
}
