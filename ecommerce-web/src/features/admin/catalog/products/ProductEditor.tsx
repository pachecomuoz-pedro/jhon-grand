"use client";

import ArrowBack from "@mui/icons-material/ArrowBack";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { errorLines } from "@/shared/api/errors";
import { ApiError } from "@/shared/api/http";
import { catalogApi } from "../api";
import type { AdminImage, AdminProduct } from "../types";
import { useCategories } from "../useCategories";
import {
  createVariantPayload, emptyForm, fromProduct, optionsOf, productFields, rowFromVariant, rowLabel,
  sameOptions, sameVariantFields, validateForm, variantFields, type ProductForm, type VariantRow,
} from "./form";
import { ImagesManager, StagedImages, type StagedImage } from "./ImagesEditor";
import { SpecsEditor } from "./SpecsEditor";
import { StockDialog } from "./StockDialog";
import { VariantsEditor } from "./VariantsEditor";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography variant="h3">{title}</Typography>
      {hint && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{hint}</Typography>}
      <Box sx={{ mt: 2 }}>{children}</Box>
    </Card>
  );
}

export function ProductEditor({ productId }: { productId?: number }) {
  const router = useRouter();
  const { categories, labels } = useCategories();
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [loading, setLoading] = useState(!!productId);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [toDelete, setToDelete] = useState<VariantRow | null>(null);
  const [confirmProduct, setConfirmProduct] = useState(false);
  const [images, setImages] = useState<AdminImage[]>([]);
  const [staged, setStaged] = useState<StagedImage[]>([]);
  const [stockRow, setStockRow] = useState<VariantRow | null>(null);

  // Lo último que sabemos que está guardado en el servidor: sirve para enviar solo lo que cambió.
  const original = useRef<Record<number, VariantRow>>({});
  const savedNames = useRef<string[]>([]);

  const apply = useCallback((p: AdminProduct) => {
    const next = fromProduct(p);
    original.current = Object.fromEntries(next.rows.map((r) => [r.id!, r]));
    savedNames.current = [...p.option_names];
    setImages(p.images ?? []);
    setForm(next);
  }, []);

  useEffect(() => {
    if (!productId) return;
    catalogApi.product(productId).then((p) => {
      apply(p);
      setLoading(false);
      const failed = Number(new URLSearchParams(window.location.search).get("fallidas"));
      if (failed > 0) setProblems([`El producto se creó, pero ${failed === 1 ? "una imagen no se pudo subir" : `${failed} imágenes no se pudieron subir`}. Vuelve a subirla(s) en la sección Imágenes.`]);
    }).catch((e) => {
      setLoadError(e instanceof ApiError && e.status === 404 ? "No existe este producto." : errorLines(e).join(" "));
      setLoading(false);
    });
  }, [productId, apply]);

  const patch = (changes: Partial<ProductForm>) => { setSaved(false); setForm((f) => ({ ...f, ...changes })); };

  async function save() {
    const errs = validateForm(form);
    if (errs.length) return setProblems(errs);
    setBusy(true);
    setProblems([]);
    setSaved(false);
    let step = "Producto";
    try {
      if (!productId) {
        const created = await catalogApi.createProduct({
          ...productFields(form), option_names: form.optionNames, variants: form.rows.map(createVariantPayload),
        });
        // El producto ya existe: sube las fotos elegidas (la primera queda como principal).
        step = "Imágenes";
        let failed = 0;
        for (const [index, item] of staged.entries()) {
          try {
            await catalogApi.uploadImage(created.id, item.file, { order: index });
          } catch {
            failed += 1;
          }
        }
        router.replace(`/admin/catalogo/productos/${created.id}${failed ? `?fallidas=${failed}` : ""}`);
        return;
      }

      const existing = form.rows.filter((r) => r.id !== null);
      const optionsChanged =
        JSON.stringify(form.optionNames) !== JSON.stringify(savedNames.current) ||
        existing.some((r) => !sameOptions(r, original.current[r.id!]));

      // 1) Opciones: ejes y valores de todas las variantes, juntos y en una sola operación.
      if (optionsChanged) {
        step = "Opciones";
        const updated = await catalogApi.setOptions(productId, {
          option_names: form.optionNames,
          variants: existing.map((r) => ({ id: r.id!, options: optionsOf(r) })),
        });
        savedNames.current = [...updated.option_names];
        for (const r of existing) original.current[r.id!] = { ...original.current[r.id!], options: optionsOf(r) };
      }

      // 2) Datos generales
      step = "Producto";
      await catalogApi.updateProduct(productId, productFields(form));

      // 3) Variantes existentes que cambiaron
      for (const r of existing) {
        if (sameVariantFields(r, original.current[r.id!])) continue;
        step = `Variante «${rowLabel(r)}»`;
        await catalogApi.updateVariant(r.id!, variantFields(r));
        original.current[r.id!] = { ...r };
      }

      // 4) Variantes nuevas (una por una, guardando su id para no duplicarlas si algo falla después)
      for (const r of form.rows.filter((x) => x.id === null)) {
        step = `Variante «${rowLabel(r)}»`;
        const v = await catalogApi.createVariant({ product: productId, ...createVariantPayload(r) });
        const row = { ...rowFromVariant(v), key: r.key };
        original.current[v.id] = row;
        setForm((f) => ({ ...f, rows: f.rows.map((x) => (x.key === r.key ? row : x)) }));
      }

      apply(await catalogApi.product(productId));
      setSaved(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setProblems(errorLines(e).map((l) => `${step}: ${l}`));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  }

  async function deleteSavedVariant() {
    const row = toDelete;
    setToDelete(null);
    if (!row?.id) return;
    try {
      await catalogApi.deleteVariant(row.id);
      delete original.current[row.id];
      setForm((f) => ({ ...f, rows: f.rows.filter((r) => r.key !== row.key) }));
    } catch (e) {
      setProblems(errorLines(e));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function deleteProduct() {
    setConfirmProduct(false);
    try {
      await catalogApi.deleteProduct(productId!);
      router.replace("/admin/catalogo/productos");
    } catch (e) {
      setProblems(errorLines(e));
    }
  }

  if (loadError) return <Alert severity="error" action={<Button href="/admin/catalogo/productos" color="inherit">Productos</Button>}>{loadError}</Alert>;
  if (loading) return <Stack gap={2}><Skeleton variant="rounded" height={120} /><Skeleton variant="rounded" height={320} /></Stack>;

  return (
    // <Stack gap={3} sx={{ maxWidth: 1100, mx: "auto", px: { xs: 2, sm: 3 } }}>
    <Stack gap={3} sx={{ maxWidth: 1600, mx: "auto", px: { xs: 2, sm: 3 } }}>
      <Box>
        <Button href="/admin/catalogo/productos" startIcon={<ArrowBack />} color="inherit" size="small" sx={{ mb: 1 }}>Productos</Button>
        <Typography variant="h2">{productId ? form.name || "Producto" : "Nuevo producto"}</Typography>
      </Box>

      {saved && <Alert severity="success" onClose={() => setSaved(false)}>Cambios guardados.</Alert>}
      {problems.length > 0 && (
        <Alert severity="error" onClose={() => setProblems([])}>
          <Stack component="ul" sx={{ m: 0, pl: 2 }}>{problems.map((p, i) => <li key={i}>{p}</li>)}</Stack>
        </Alert>
      )}

      <Section title="Información general" hint="Nombre, categoría, marca y descripción. Se muestran en la tienda y en los listados.">
        <Stack gap={2}>
          <TextField label="Nombre" value={form.name} onChange={(e) => patch({ name: e.target.value })} required />
          <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
            <TextField select label="Categoría" value={form.category} onChange={(e) => patch({ category: Number(e.target.value) })} required fullWidth helperText={categories && !categories.length ? "Primero crea una categoría." : undefined}>
              {(categories ?? []).map((c) => <MenuItem key={c.id} value={c.id}>{labels.get(c.id)}{c.is_active ? "" : " (inactiva)"}</MenuItem>)}
            </TextField>
            <TextField label="Marca (opcional)" value={form.brand} onChange={(e) => patch({ brand: e.target.value })} fullWidth />
          </Stack>
          <TextField label="Sustancia activa (opcional)" value={form.activeSubstance} onChange={(e) => patch({ activeSubstance: e.target.value })} helperText="Los productos con la misma sustancia activa aparecen como relacionados y se encuentran al buscarla." />
          <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
            <TextField label="Laboratorio (opcional)" value={form.laboratory} onChange={(e) => patch({ laboratory: e.target.value })} fullWidth />
            <TextField label="Código de barras (opcional)" value={form.barcode} onChange={(e) => patch({ barcode: e.target.value })} fullWidth helperText="También sirve para buscar el producto." />
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
            <TextField label="Tasa de IVA (%)" type="number" value={form.vatRate} onChange={(e) => patch({ vatRate: e.target.value })} fullWidth slotProps={{ htmlInput: { min: 0, max: 100, step: "0.01" } }} helperText="Informativa. Ej.: 0 o 16." />
            <TextField label="Precio máximo al público" type="number" value={form.maxPublicPrice} onChange={(e) => patch({ maxPublicPrice: e.target.value })} fullWidth slotProps={{ htmlInput: { min: 0, step: "0.01" } }} helperText="Informativo; no cambia el precio de venta." />
            <TextField label="Cantidad por corrugado" type="number" value={form.unitsPerCase} onChange={(e) => patch({ unitsPerCase: e.target.value })} fullWidth slotProps={{ htmlInput: { min: 1, step: 1 } }} helperText="Piezas por caja." />
          </Stack>
          <FormControlLabel control={<Switch checked={form.coldChain} onChange={(e) => patch({ coldChain: e.target.checked })} />} label="Red fría (requiere refrigeración, 2–8 °C): muestra una leyenda destacada" />
          <TextField label="Descripción" value={form.description} onChange={(e) => patch({ description: e.target.value })} multiline minRows={4} />
          <Stack direction="row" gap={3} flexWrap="wrap">
            <FormControlLabel control={<Switch checked={form.isActive} onChange={(e) => patch({ isActive: e.target.checked })} />} label="Activo (visible en la tienda)" />
            <FormControlLabel control={<Switch checked={form.isFeatured} onChange={(e) => patch({ isFeatured: e.target.checked })} />} label="Destacado (aparece en el inicio)" />
          </Stack>
        </Stack>
      </Section>

      <Section title="Opciones y variantes" hint="Precio, SKU y existencias se manejan por variante. Un producto sin opciones tiene una sola.">
        <VariantsEditor form={form} onChange={patch} onDeleteSaved={setToDelete} onAdjustStock={setStockRow} disabled={busy} />
      </Section>

      <Section title="Imágenes" hint={productId ? undefined : "Elige las fotos del producto; se suben al crearlo."}>
        {productId ? (
          <ImagesManager
            productId={productId} images={images} onChange={setImages}
            variants={form.rows.filter((r) => r.id !== null).map((r) => ({ id: r.id!, label: rowLabel(r) }))}
          />
        ) : (
          <StagedImages staged={staged} onChange={setStaged} disabled={busy} />
        )}
      </Section>

      <Section title="Características" hint="Datos informativos que se muestran en la ficha del producto (Material, Garantía, Peso…).">
        <SpecsEditor specs={form.specs} onChange={(specs) => patch({ specs })} />
      </Section>


      <Stack direction="row" gap={2} justifyContent="space-between" sx={{ position: "sticky", bottom: 0, py: 2, bgcolor: "background.subtle", borderTop: 1, borderColor: "divider", zIndex: 5 }}>
        <Box>{productId && <Button color="error" onClick={() => setConfirmProduct(true)} disabled={busy}>Eliminar producto</Button>}</Box>
        <Stack direction="row" gap={1.5}>
          <Button href="/admin/catalogo/productos" color="inherit" disabled={busy}>Cancelar</Button>
          <Button variant="contained" size="large" onClick={save} disabled={busy}>{busy ? "Guardando…" : productId ? "Guardar cambios" : "Crear producto"}</Button>
        </Stack>
      </Stack>

      <StockDialog
        open={!!stockRow} variantId={stockRow?.id ?? null} stock={stockRow?.stock ?? 0}
        title={`${form.name || "Producto"} · ${stockRow ? rowLabel(stockRow) : ""}`}
        onClose={() => setStockRow(null)}
        onStock={(id, stock) => {
          if (original.current[id]) original.current[id] = { ...original.current[id], stock };
          setForm((f) => ({ ...f, rows: f.rows.map((r) => (r.id === id ? { ...r, stock } : r)) }));
          setStockRow((r) => (r && r.id === id ? { ...r, stock } : r));
        }}
      />

      <Dialog open={!!toDelete} onClose={() => setToDelete(null)}>
        <DialogTitle>¿Eliminar la variante «{toDelete ? rowLabel(toDelete) : ""}»?</DialogTitle>
        <DialogContent><Typography color="text.secondary">Se elimina de inmediato. Si ya tiene movimientos de inventario o pedidos no se podrá; en ese caso desactívala.</Typography></DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setToDelete(null)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={deleteSavedVariant}>Eliminar</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirmProduct} onClose={() => setConfirmProduct(false)}>
        <DialogTitle>¿Eliminar este producto?</DialogTitle>
        <DialogContent><Typography color="text.secondary">Si ya tiene pedidos no se podrá eliminar; desactívalo para ocultarlo de la tienda.</Typography></DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setConfirmProduct(false)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={deleteProduct}>Eliminar</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
