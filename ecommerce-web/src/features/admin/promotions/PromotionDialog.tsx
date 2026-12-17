"use client";

import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorLines, fieldErrors } from "@/shared/api/errors";
import { catalogApi } from "../catalog/api";
import { promotionsApi } from "./api";
import { KIND_LABEL, type GiftOption, type PromoKind, type Promotion } from "./types";

interface ScopeOpt { id: number; name: string }

interface Form {
  name: string;
  kind: PromoKind;
  code: string;
  discount_type: "percent" | "fixed";
  value: string;
  max_discount: string;
  min_subtotal: string;
  buy_quantity: string;
  gift: GiftOption | null;
  cats: ScopeOpt[];
  prods: ScopeOpt[];
  vars: ScopeOpt[];
  starts_at: string;
  ends_at: string;
  max_redemptions: string;
  max_per_customer: string;
  is_active: boolean;
}

const EMPTY: Form = {
  name: "", kind: "coupon", code: "", discount_type: "percent", value: "", max_discount: "", min_subtotal: "0",
  buy_quantity: "3", gift: null, cats: [], prods: [], vars: [], starts_at: "", ends_at: "", max_redemptions: "", max_per_customer: "", is_active: true,
};

/** ISO → valor de <input type="datetime-local"> en hora local. */
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);
const num = (v: string) => (v.trim() === "" ? null : Number(v));

interface Props {
  open: boolean;
  promo: Promotion | null; // null = nueva
  onClose: () => void;
  onSaved: () => void;
}

export function PromotionDialog({ open, promo, onClose, onSaved }: Props) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [options, setOptions] = useState<GiftOption[]>([]);
  const [giftSearch, setGiftSearch] = useState("");
  const [allCats, setAllCats] = useState<ScopeOpt[]>([]);
  const [prodOpts, setProdOpts] = useState<ScopeOpt[]>([]);
  const [prodSearch, setProdSearch] = useState("");
  const [varOpts, setVarOpts] = useState<ScopeOpt[]>([]);
  const [varSearch, setVarSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setProblems([]); setErrors({});
    setForm(
      promo
        ? {
            name: promo.name, kind: promo.kind, code: promo.code,
            discount_type: promo.discount_type === "fixed" ? "fixed" : "percent",
            value: promo.kind === "gift" ? "" : String(Number(promo.value)),
            max_discount: promo.max_discount ? String(Number(promo.max_discount)) : "",
            min_subtotal: String(Number(promo.min_subtotal)),
            buy_quantity: promo.buy_quantity ? String(promo.buy_quantity) : "3",
            gift: promo.gift_variant ? { id: promo.gift_variant, label: promo.gift_name ?? "", stock: 0, track_inventory: false } : null,
            cats: promo.category_names.length ? promo.category_names : promo.categories.map((id) => ({ id, name: `#${id}` })),
            prods: promo.product_names,
            vars: promo.variant_names,
            starts_at: toLocal(promo.starts_at), ends_at: toLocal(promo.ends_at),
            max_redemptions: promo.max_redemptions ? String(promo.max_redemptions) : "",
            max_per_customer: promo.max_per_customer ? String(promo.max_per_customer) : "",
            is_active: promo.is_active,
          }
        : EMPTY,
    );
  }, [open, promo]);

  useEffect(() => {
    if (!open || form.kind !== "gift") return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      promotionsApi.giftOptions(giftSearch, ctrl.signal).then(setOptions).catch(() => {});
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [open, form.kind, giftSearch]);

  useEffect(() => {
    if (!open) return;
    catalogApi.categories().then((c) => setAllCats(c.map((x) => ({ id: x.id, name: x.name })))).catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      catalogApi.products({ search: prodSearch } as never).then((r) => setProdOpts(r.results.map((x) => ({ id: x.id, name: x.name })))).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [open, prodSearch]);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      promotionsApi.giftOptions(varSearch, ctrl.signal).then((r) => setVarOpts(r.map((x) => ({ id: x.id, name: x.label })))).catch(() => {});
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [open, varSearch]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const gift = form.kind === "gift";

  async function save() {
    setBusy(true); setProblems([]); setErrors({});
    const body = {
      name: form.name.trim(),
      kind: form.kind,
      code: form.kind === "coupon" ? form.code.trim().toUpperCase() : "",
      discount_type: gift ? "" : form.discount_type,
      value: gift ? "0" : form.value,
      max_discount: !gift && form.discount_type === "percent" ? num(form.max_discount) : null,
      min_subtotal: form.min_subtotal || "0",
      buy_quantity: gift ? num(form.buy_quantity) : null,
      gift_variant: gift ? (form.gift?.id ?? null) : null,
      categories: form.cats.map((c) => c.id),
      products: form.prods.map((p) => p.id),
      variants: form.vars.map((v) => v.id),
      starts_at: toIso(form.starts_at),
      ends_at: toIso(form.ends_at),
      max_redemptions: num(form.max_redemptions),
      max_per_customer: num(form.max_per_customer),
      is_active: form.is_active,
    };
    try {
      await (promo ? promotionsApi.update(promo.id, body as never) : promotionsApi.create(body as never));
      onSaved();
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      setProblems(errorLines(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{promo ? "Editar promoción" : "Nueva promoción"}</DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ pt: 1 }}>
          {problems.length > 0 && <Alert severity="error">{problems.join(" ")}</Alert>}
          <TextField
            select label="¿Qué quieres crear?" value={form.kind} disabled={!!promo} onChange={(e) => set({ kind: e.target.value as PromoKind })}
            helperText={
              form.kind === "coupon" ? "El cliente escribe un código en su carrito para obtener el descuento."
              : form.kind === "automatic" ? "Se aplica solo a todos los clientes cuando cumplen la condición. No necesitan código."
              : "Compra N piezas y llévate un producto de regalo que tú eliges."
            }
          >
            {(Object.keys(KIND_LABEL) as PromoKind[]).map((k) => <MenuItem key={k} value={k}>{KIND_LABEL[k]}</MenuItem>)}
          </TextField>
          <TextField label="Nombre" value={form.name} onChange={(e) => set({ name: e.target.value })} error={!!errors.name} helperText={errors.name ?? "Lo ve el cliente en su carrito y su pedido."} required slotProps={{ htmlInput: { maxLength: 120 } }} />
          {form.kind === "coupon" && (
            <TextField label="Código" value={form.code} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s/g, "") })} error={!!errors.code} helperText={errors.code ?? "Ej: VERANO10. No distingue mayúsculas."} required slotProps={{ htmlInput: { maxLength: 30 } }} />
          )}
          {!gift && (
            <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
              <TextField select label="Tipo de descuento" value={form.discount_type} onChange={(e) => set({ discount_type: e.target.value as "percent" | "fixed" })} fullWidth>
                <MenuItem value="percent">Porcentaje (%)</MenuItem>
                <MenuItem value="fixed">Monto fijo ($)</MenuItem>
              </TextField>
              <TextField label={form.discount_type === "percent" ? "Porcentaje" : "Monto"} type="number" value={form.value} onChange={(e) => set({ value: e.target.value })} error={!!errors.value} helperText={errors.value} fullWidth required slotProps={{ htmlInput: { min: 0, step: form.discount_type === "percent" ? "1" : "0.01" } }} />
            </Stack>
          )}
          {!gift && form.discount_type === "percent" && (
            <TextField label="Descuento máximo en pesos (opcional)" type="number" value={form.max_discount} onChange={(e) => set({ max_discount: e.target.value })} error={!!errors.max_discount} helperText={errors.max_discount ?? "Tope para que un porcentaje no se pase en compras grandes."} slotProps={{ htmlInput: { min: 0, step: "0.01" } }} />
          )}
          {gift && (
            <>
              <TextField label="Piezas que debe comprar" type="number" value={form.buy_quantity} onChange={(e) => set({ buy_quantity: e.target.value })} error={!!errors.buy_quantity} helperText={errors.buy_quantity ?? "Compra 3 → llévate el regalo. Suma todas las piezas del carrito."} slotProps={{ htmlInput: { min: 1, step: 1 } }} />
              <Autocomplete
                options={options}
                value={form.gift}
                onChange={(_, v) => set({ gift: v })}
                inputValue={giftSearch}
                onInputChange={(_, v, reason) => { if (reason !== "reset") setGiftSearch(v); }}
                getOptionLabel={(o) => o.label}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                filterOptions={(x) => x}
                noOptionsText="Sin resultados"
                renderOption={(props, o) => (
                  <li {...props} key={o.id}>
                    <Stack>
                      <span>{o.label}</span>
                      {o.track_inventory && <Typography variant="caption" color="text.secondary">{o.stock} en existencia</Typography>}
                    </Stack>
                  </li>
                )}
                renderInput={(p) => <TextField {...p} label="Producto de regalo" error={!!errors.gift_variant} helperText={errors.gift_variant ?? "Se agrega gratis al pedido y descuenta su inventario. Si se agota, la promoción deja de aplicar."} />}
              />
            </>
          )}
          <Typography variant="subtitle2" sx={{ mt: 1 }}>¿A qué productos aplica?</Typography>
          <Autocomplete
            multiple
            options={allCats}
            value={form.cats}
            onChange={(_, v) => set({ cats: v })}
            getOptionLabel={(o) => o.name}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            renderInput={(p) => <TextField {...p} label="Categorías" helperText={errors.categories ?? "Incluye sus subcategorías. Si dejas categorías, productos y variantes vacíos = toda la tienda."} />}
          />
          <Autocomplete
            multiple
            options={prodOpts}
            value={form.prods}
            onChange={(_, v) => set({ prods: v })}
            onInputChange={(_, v) => setProdSearch(v)}
            filterOptions={(x) => x}
            getOptionLabel={(o) => o.name}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            renderInput={(p) => <TextField {...p} label="Productos completos (todas sus variantes)" helperText={errors.products} />}
          />
          <Autocomplete
            multiple
            options={varOpts}
            value={form.vars}
            onChange={(_, v) => set({ vars: v })}
            onInputChange={(_, v) => setVarSearch(v)}
            filterOptions={(x) => x}
            getOptionLabel={(o) => o.name}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            renderInput={(p) => <TextField {...p} label="Variantes específicas (talla, color…)" helperText={errors.variants ?? (gift ? "Solo estas piezas cuentan para llegar a la cantidad." : "El descuento solo se calcula sobre estas piezas.")} />}
          />
          <TextField label="Compra mínima (opcional)" type="number" value={form.min_subtotal} onChange={(e) => set({ min_subtotal: e.target.value })} error={!!errors.min_subtotal} helperText={errors.min_subtotal ?? "Subtotal del carrito para que aplique. 0 = sin mínimo."} slotProps={{ htmlInput: { min: 0, step: "0.01" } }} />
          <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
            <TextField label="Empieza" type="datetime-local" value={form.starts_at} onChange={(e) => set({ starts_at: e.target.value })} fullWidth slotProps={{ inputLabel: { shrink: true } }} helperText="Vacío = ya" />
            <TextField label="Termina" type="datetime-local" value={form.ends_at} onChange={(e) => set({ ends_at: e.target.value })} error={!!errors.ends_at} helperText={errors.ends_at ?? "Vacío = sin fecha final"} fullWidth slotProps={{ inputLabel: { shrink: true } }} />
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
            <TextField label="Usos máximos (total)" type="number" value={form.max_redemptions} onChange={(e) => set({ max_redemptions: e.target.value })} helperText="Vacío = sin límite" fullWidth slotProps={{ htmlInput: { min: 1, step: 1 } }} />
            <TextField label="Usos por cliente" type="number" value={form.max_per_customer} onChange={(e) => set({ max_per_customer: e.target.value })} helperText="Vacío = sin límite" fullWidth slotProps={{ htmlInput: { min: 1, step: 1 } }} />
          </Stack>
          <FormControlLabel control={<Switch checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} />} label="Activa" />
          <Typography variant="caption" color="text.secondary">
            Si varias promociones aplican a la misma compra, solo se usa la que más beneficia al cliente; nunca se suman.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button variant="contained" onClick={save} disabled={busy || !form.name.trim()}>{busy ? "Guardando…" : "Guardar"}</Button>
      </DialogActions>
    </Dialog>
  );
}
