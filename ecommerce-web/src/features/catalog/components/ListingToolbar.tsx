"use client";

import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

const SORTS = [
  { value: "name", label: "Nombre (A-Z)" },
  { value: "price", label: "Menor precio" },
  { value: "-price", label: "Mayor precio" },
  { value: "newest", label: "Más recientes" },
];

/** Orden y rango de precio. Todo vive en la URL, así se puede compartir y funciona el botón «atrás». */
export function ListingToolbar({ total }: { total: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [min, setMin] = useState(params.get("min_price") ?? "");
  const [max, setMax] = useState(params.get("max_price") ?? "");

  function update(changes: Record<string, string | null>) {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) (v ? q.set(k, v) : q.delete(k));
    q.delete("page");
    const qs = q.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  const hasFilters = !!(params.get("min_price") || params.get("max_price"));

  return (
    <Stack direction={{ xs: "column", md: "row" }} gap={2} alignItems={{ md: "center" }} justifyContent="space-between" sx={{ mb: 3 }}>
      <Typography color="text.secondary">{total} {total === 1 ? "producto" : "productos"}</Typography>
      <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
        <TextField size="small" label="Mín." type="number" value={min} onChange={(e) => setMin(e.target.value)} sx={{ width: 100 }} slotProps={{ htmlInput: { min: 0 } }} />
        <TextField size="small" label="Máx." type="number" value={max} onChange={(e) => setMax(e.target.value)} sx={{ width: 100 }} slotProps={{ htmlInput: { min: 0 } }} />
        <Button variant="outlined" color="inherit" onClick={() => update({ min_price: min || null, max_price: max || null })}>Aplicar</Button>
        {hasFilters && (
          <Button color="inherit" onClick={() => { setMin(""); setMax(""); update({ min_price: null, max_price: null }); }}>Limpiar</Button>
        )}
        <TextField select size="small" label="Ordenar por" value={params.get("ordering") ?? "name"} onChange={(e) => update({ ordering: e.target.value === "name" ? null : e.target.value })} sx={{ minWidth: 170 }}>
          {SORTS.map((s) => <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>)}
        </TextField>
      </Stack>
    </Stack>
  );
}
