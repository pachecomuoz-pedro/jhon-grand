import type { AdminProduct, AdminVariant } from "../types";

export interface VariantRow {
  key: string; // identificador local (las filas nuevas aún no tienen id)
  id: number | null;
  sku: string;
  options: Record<string, string>;
  price: string;
  compareAt: string;
  trackInventory: boolean;
  isActive: boolean;
  stock: number | null; // solo variantes ya guardadas
  initialStock: string; // solo variantes nuevas
}

export interface SpecRow {
  key: string;
  name: string;
  value: string;
}

export interface ProductForm {
  name: string;
  category: number | "";
  brand: string;
  activeSubstance: string;
  laboratory: string;
  barcode: string;
  vatRate: string;
  maxPublicPrice: string;
  unitsPerCase: string;
  coldChain: boolean;
  description: string;
  isActive: boolean;
  isFeatured: boolean;
  optionNames: string[];
  rows: VariantRow[];
  specs: SpecRow[];
}

let counter = 0;
export const newKey = () => `k${++counter}`;

export function newRow(optionNames: string[], base: Partial<VariantRow> = {}): VariantRow {
  return {
    key: newKey(), id: null, sku: "", options: Object.fromEntries(optionNames.map((n) => [n, ""])),
    price: "", compareAt: "", trackInventory: true, isActive: true, stock: null, initialStock: "0", ...base,
  };
}

export function rowFromVariant(v: AdminVariant): VariantRow {
  return {
    key: newKey(), id: v.id, sku: v.sku ?? "", options: { ...v.options }, price: v.price,
    compareAt: v.compare_at_price ?? "", trackInventory: v.track_inventory, isActive: v.is_active, stock: v.stock, initialStock: "0",
  };
}

export const emptyForm = (): ProductForm => ({
  name: "", category: "", brand: "", activeSubstance: "", laboratory: "", barcode: "", vatRate: "", maxPublicPrice: "", unitsPerCase: "", coldChain: false, description: "", isActive: true, isFeatured: false,
  optionNames: [], rows: [newRow([])], specs: [],
});

export function fromProduct(p: AdminProduct): ProductForm {
  return {
    name: p.name, category: p.category, brand: p.brand, activeSubstance: p.active_substance ?? "", laboratory: p.laboratory ?? "", barcode: p.barcode ?? "", vatRate: p.vat_rate ?? "", maxPublicPrice: p.max_public_price ?? "", unitsPerCase: p.units_per_case != null ? String(p.units_per_case) : "", coldChain: p.cold_chain ?? false, description: p.description, isActive: p.is_active, isFeatured: p.is_featured,
    optionNames: [...p.option_names], rows: p.variants.map(rowFromVariant),
    specs: Object.entries(p.specs ?? {}).map(([name, value]) => ({ key: newKey(), name, value: String(value) })),
  };
}

const trimmed = (options: Record<string, string>) => Object.fromEntries(Object.entries(options).map(([k, v]) => [k, v.trim()]));

export function productFields(f: ProductForm) {
  const specs: Record<string, string> = {};
  for (const s of f.specs) if (s.name.trim()) specs[s.name.trim()] = s.value.trim();
  return {
    name: f.name.trim(), category: f.category, brand: f.brand.trim(), active_substance: f.activeSubstance.trim(), laboratory: f.laboratory.trim(), barcode: f.barcode.trim(),
    vat_rate: f.vatRate.trim() === "" ? null : f.vatRate.trim(), max_public_price: f.maxPublicPrice.trim() === "" ? null : f.maxPublicPrice.trim(),
    units_per_case: f.unitsPerCase.trim() === "" ? null : Number(f.unitsPerCase), cold_chain: f.coldChain, description: f.description.trim(), specs,
    is_active: f.isActive, is_featured: f.isFeatured,
  };
}

/** Campos de una variante (sin existencias: esas solo cambian con movimientos de inventario). */
export function variantFields(r: VariantRow) {
  return {
    sku: r.sku.trim(), options: trimmed(r.options), price: r.price.trim(),
    compare_at_price: r.compareAt.trim() === "" ? null : r.compareAt.trim(),
    track_inventory: r.trackInventory, is_active: r.isActive,
  };
}

export const createVariantPayload = (r: VariantRow) => ({ ...variantFields(r), initial_stock: r.trackInventory ? Math.max(0, Math.floor(Number(r.initialStock) || 0)) : 0 });

export const optionsOf = (r: VariantRow) => trimmed(r.options);
export const sameOptions = (a: VariantRow, b: VariantRow) => JSON.stringify(sortKeys(optionsOf(a))) === JSON.stringify(sortKeys(optionsOf(b)));
const sortKeys = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

export const sameVariantFields = (a: VariantRow, b: VariantRow) =>
  a.sku.trim() === b.sku.trim() && a.price.trim() === b.price.trim() && a.compareAt.trim() === b.compareAt.trim() &&
  a.trackInventory === b.trackInventory && a.isActive === b.isActive;

export const rowLabel = (r: VariantRow) => Object.values(r.options).filter(Boolean).join(" / ") || "Única";

/** Revisiones rápidas antes de enviar; el servidor vuelve a validar todo. */
export function validateForm(f: ProductForm): string[] {
  const out: string[] = [];
  if (!f.name.trim()) out.push("Escribe el nombre del producto.");
  if (f.category === "") out.push("Elige una categoría.");
  if (!f.rows.length) out.push("Agrega al menos una variante.");
  const seen = new Set<string>();
  f.rows.forEach((r, i) => {
    const n = i + 1;
    if (r.price.trim() === "" || Number(r.price) < 0 || Number.isNaN(Number(r.price))) out.push(`Variante ${n}: escribe un precio válido.`);
    if (r.compareAt.trim() !== "" && Number(r.compareAt) <= Number(r.price)) out.push(`Variante ${n}: el precio anterior debe ser mayor al precio.`);
    if (f.optionNames.some((name) => !(r.options[name] ?? "").trim())) out.push(`Variante ${n}: completa todas las opciones.`);
    const sig = JSON.stringify(sortKeys(optionsOf(r)));
    if (seen.has(sig)) out.push(`Variante ${n}: repite las opciones de otra variante.`);
    seen.add(sig);
  });
  return out;
}
