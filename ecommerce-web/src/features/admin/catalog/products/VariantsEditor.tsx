"use client";

import AddIcon from "@mui/icons-material/Add";
import AutoAwesomeOutlined from "@mui/icons-material/AutoAwesomeOutlined";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import ExpandLessRounded from "@mui/icons-material/ExpandLessRounded";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Fragment, useRef, useState } from "react";
import { newRow, rowLabel, type ProductForm, type VariantRow } from "./form";

interface Props {
  form: ProductForm;
  onChange: (patch: Partial<ProductForm>) => void;
  /** Quitar una variante ya guardada (se confirma y se borra en el servidor). */
  onDeleteSaved: (row: VariantRow) => void;
  /** Abrir el ajuste de existencias de una variante ya guardada. */
  onAdjustStock: (row: VariantRow) => void;
  disabled?: boolean;
}

const splitValues = (text: string) => [...new Set(text.split(",").map((v) => v.trim()).filter(Boolean))];
const cartesian = (lists: string[][]): string[][] => lists.reduce<string[][]>((acc, list) => acc.flatMap((a) => list.map((v) => [...a, v])), [[]]);

export function VariantsEditor({ form, onChange, onDeleteSaved, onAdjustStock, disabled }: Props) {
  const { optionNames, rows } = form;
  const [axis, setAxis] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [genError, setGenError] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const hasAxes = optionNames.length > 0;
  const [axisHint, setAxisHint] = useState(false);
  const axisRef = useRef<HTMLInputElement>(null);

  function addAxis() {
    const name = axis.trim();
    if (!name) return;
    if (optionNames.some((n) => n.toLowerCase() === name.toLowerCase())) {
      setGenError(`Ya existe la opción «${name}».`);
      return;
    }
    setGenError("");
    setAxis("");
    onChange({ optionNames: [...optionNames, name], rows: rows.map((r) => ({ ...r, options: { ...r.options, [name]: "" } })) });
  }

  function removeAxis(name: string) {
    onChange({
      optionNames: optionNames.filter((n) => n !== name),
      rows: rows.map((r) => { const { [name]: _gone, ...rest } = r.options; return { ...r, options: rest }; }),
    });
  }

  function updateRow(key: string, patch: Partial<VariantRow>) {
    onChange({ rows: rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) });
  }

  /** Crea una fila por cada combinación (Talla × Color…) que todavía no exista. */
  function generate() {
    const lists = optionNames.map((n) => splitValues(values[n] ?? ""));
    if (lists.some((l) => !l.length)) {
      setGenError("Escribe al menos un valor (separados por coma) para cada opción.");
      return;
    }
    setGenError("");
    const sig = (o: Record<string, string>) => JSON.stringify(optionNames.map((n) => (o[n] ?? "").trim().toLowerCase()));
    const have = new Set(rows.map((r) => sig(r.options)));
    // La fila vacía de ejemplo (sin datos) sobra al generar.
    const base = rows.filter((r) => r.id !== null || optionNames.some((n) => (r.options[n] ?? "").trim()) || r.price.trim());
    const template = base[0] ?? rows[0];
    const created = cartesian(lists)
      .map((combo) => Object.fromEntries(optionNames.map((n, i) => [n, combo[i]])))
      .filter((o) => !have.has(sig(o)))
      .map((options) => newRow(optionNames, {
        options, price: template?.price ?? "", compareAt: template?.compareAt ?? "", barcode: "",
        description: template?.description ?? "", vatRate: template?.vatRate ?? "",
        maxPublicPrice: template?.maxPublicPrice ?? "", unitsPerCase: template?.unitsPerCase ?? "",
      }));
    onChange({ rows: [...base, ...created] });
    setValues({});
  }

  const savedCount = rows.filter((r) => r.id !== null).length;

  return (
    <Stack gap={3}>
      {/* 1. Ejes de variación */}
      <Box>
        <Typography variant="h4">Opciones de variación</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Si el producto cambia por talla, color, capacidad… agrega aquí esas opciones. Si es un producto único, déjalo sin opciones.
        </Typography>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
          {optionNames.map((n) => <Chip key={n} label={n} onDelete={disabled ? undefined : () => removeAxis(n)} />)}
          <TextField
            size="small" placeholder="Ej. Talla" value={axis} disabled={disabled} inputRef={axisRef}
            onChange={(e) => setAxis(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addAxis(); } }}
            sx={{ width: 160 }}
          />
          <Button onClick={addAxis} startIcon={<AddIcon />} color="inherit" disabled={disabled || !axis.trim()}>Agregar opción</Button>
        </Stack>
      </Box>

      {axisHint && !hasAxes && (
        <Alert severity="info" onClose={() => setAxisHint(false)}>
          Para tener varias variantes primero agrega una <b>opción</b> (por ejemplo «Presentación» o «Concentración») en el cuadro de arriba y luego presiona «Agregar variante».
        </Alert>
      )}

      {/* 2. Generador de combinaciones */}
      {hasAxes && (
        <Box sx={{ p: 2, borderRadius: 3, bgcolor: "brandTint" }}>
          <Stack direction="row" gap={1} alignItems="center" sx={{ mb: 1.5 }}>
            <AutoAwesomeOutlined fontSize="small" />
            <Typography sx={{ fontWeight: 700 }}>Generar combinaciones</Typography>
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} gap={1.5} alignItems={{ sm: "flex-start" }}>
            {optionNames.map((n) => (
              <TextField key={n} size="small" label={`Valores de ${n}`} placeholder={n.toLowerCase().includes("talla") ? "S, M, L" : "Rojo, Azul"} helperText="Separados por coma"
                value={values[n] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [n]: e.target.value }))} sx={{ flex: 1, bgcolor: "background.paper", borderRadius: 1 }} disabled={disabled} />
            ))}
            <Button variant="contained" onClick={generate} disabled={disabled} sx={{ mt: { sm: 0.25 } }}>Generar</Button>
          </Stack>
        </Box>
      )}
      {genError && <Alert severity="warning" onClose={() => setGenError("")}>{genError}</Alert>}

      {/* 3. Tabla de variantes */}
      <Box>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
          <Typography variant="h4">Variantes ({rows.length})</Typography>
          <Button
            startIcon={<AddIcon />} variant="contained" color="success" size="large" disabled={disabled}
            sx={{ fontWeight: 800, px: 3, boxShadow: 3 }}
            onClick={() => {
              if (!hasAxes) { setAxisHint(true); axisRef.current?.focus(); axisRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
              onChange({ rows: [...rows, newRow(optionNames, { price: rows[0]?.price ?? "", description: rows[0]?.description ?? "", vatRate: rows[0]?.vatRate ?? "", unitsPerCase: rows[0]?.unitsPerCase ?? "" })] });
            }}
          >
            Agregar variante
          </Button>
        </Stack>
        <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 3 }}>
          <Table size="small" sx={{ minWidth: 760 + optionNames.length * 140 }}>
            <TableHead>
              <TableRow>
                {optionNames.map((n) => <TableCell key={n}>{n}</TableCell>)}
                <TableCell>SKU</TableCell><TableCell>Precio</TableCell><TableCell>Precio anterior</TableCell>
                <TableCell>{rows.every((r) => r.id === null) ? "Stock inicial" : "Existencias"}</TableCell><TableCell>Activa</TableCell><TableCell>Ficha</TableCell><TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <Fragment key={r.key}>
                <TableRow>
                  {optionNames.map((n) => (
                    <TableCell key={n}>
                      <TextField size="small" value={r.options[n] ?? ""} disabled={disabled} onChange={(e) => updateRow(r.key, { options: { ...r.options, [n]: e.target.value } })} sx={{ minWidth: 110 }} />
                    </TableCell>
                  ))}
                  <TableCell><TextField size="small" placeholder="Automático" value={r.sku} disabled={disabled} onChange={(e) => updateRow(r.key, { sku: e.target.value })} sx={{ minWidth: 120 }} /></TableCell>
                  <TableCell><TextField size="small" type="number" value={r.price} disabled={disabled} onChange={(e) => updateRow(r.key, { price: e.target.value })} sx={{ width: 110 }} slotProps={{ htmlInput: { min: 0, step: "0.01" } }} /></TableCell>
                  <TableCell><TextField size="small" type="number" value={r.compareAt} disabled={disabled} onChange={(e) => updateRow(r.key, { compareAt: e.target.value })} sx={{ width: 110 }} slotProps={{ htmlInput: { min: 0, step: "0.01" } }} /></TableCell>
                  <TableCell>
                    <Stack direction="row" alignItems="center" gap={0.5}>
                      {r.id !== null ? (
                        <>
                          <Chip size="small" label={r.trackInventory ? r.stock : "Sin control"} color={r.trackInventory && r.stock === 0 ? "error" : "default"} variant="outlined" />
                          {r.trackInventory && <Button size="small" color="inherit" startIcon={<Inventory2Outlined fontSize="small" />} onClick={() => onAdjustStock(r)} disabled={disabled}>Ajustar</Button>}
                        </>
                      ) : r.trackInventory ? (
                        <TextField size="small" type="number" label="Cantidad" value={r.initialStock} disabled={disabled} onChange={(e) => updateRow(r.key, { initialStock: e.target.value })} sx={{ width: 90 }} slotProps={{ htmlInput: { min: 0 } }} />
                      ) : <Chip size="small" label="Sin control" variant="outlined" />}
                      <Switch size="small" checked={r.trackInventory} disabled={disabled || r.id !== null} onChange={(e) => updateRow(r.key, { trackInventory: e.target.checked })} slotProps={{ input: { "aria-label": "Controlar existencias" } }} />
                    </Stack>
                  </TableCell>
                  <TableCell><Switch size="small" checked={r.isActive} disabled={disabled} onChange={(e) => updateRow(r.key, { isActive: e.target.checked })} slotProps={{ input: { "aria-label": "Variante activa" } }} /></TableCell>
                  <TableCell>
                    <Button
                      size="small" color="inherit" onClick={() => setOpen((o) => ({ ...o, [r.key]: !o[r.key] }))}
                      endIcon={open[r.key] ? <ExpandLessRounded /> : <ExpandMoreRounded />} aria-expanded={!!open[r.key]}
                    >
                      Ficha
                    </Button>
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      aria-label="Quitar variante" disabled={disabled || rows.length <= 1 || (r.id !== null && savedCount <= 1)}
                      onClick={() => (r.id === null ? onChange({ rows: rows.filter((x) => x.key !== r.key) }) : onDeleteSaved(r))}
                    >
                      <DeleteOutline />
                    </IconButton>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell colSpan={optionNames.length + 8} sx={{ py: 0, borderBottom: open[r.key] ? undefined : "none" }}>
                    <Collapse in={!!open[r.key]} unmountOnExit>
                      <Stack gap={2} sx={{ py: 2, position: "sticky", left: 0, width: "min(100%, 760px)" }}>
                        <Typography variant="subtitle2">Ficha de «{rowLabel(r)}»</Typography>
                        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" } }}>
                          <TextField label="Código de barras" value={r.barcode} disabled={disabled} onChange={(e) => updateRow(r.key, { barcode: e.target.value })} fullWidth helperText="También sirve para buscar el producto." />
                          <TextField label="Tasa de IVA (%)" type="number" value={r.vatRate} disabled={disabled} onChange={(e) => updateRow(r.key, { vatRate: e.target.value })} fullWidth slotProps={{ htmlInput: { min: 0, max: 100, step: "0.01" } }} helperText="Informativa. Ej.: 0 o 16." />
                          <TextField label="Precio máximo al público" type="number" value={r.maxPublicPrice} disabled={disabled} onChange={(e) => updateRow(r.key, { maxPublicPrice: e.target.value })} fullWidth slotProps={{ htmlInput: { min: 0, step: "0.01" } }} helperText="Informativo; no cambia el precio de venta." />
                          <TextField label="Cantidad por corrugado" type="number" value={r.unitsPerCase} disabled={disabled} onChange={(e) => updateRow(r.key, { unitsPerCase: e.target.value })} fullWidth slotProps={{ htmlInput: { min: 1, step: 1 } }} helperText="Piezas por caja." />
                        </Box>
                        <TextField label="Descripción" value={r.description} disabled={disabled} onChange={(e) => updateRow(r.key, { description: e.target.value })} multiline minRows={3} />
                      </Stack>
                    </Collapse>
                  </TableCell>
                </TableRow>
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
          Las existencias de una variante guardada cambian con «Ajustar» (entradas, mermas, devoluciones), que deja un historial. Una variante con historial no se puede eliminar: desactívala.
        </Typography>
      </Box>
    </Stack>
  );
}

