import type { AdminProduct, AdminVariant } from "../types";

export interface VariantRow {
  key: string; // identificador local (las filas nuevas aún no tienen id)
  id: number | null;
  sku: string;
  options: Record<string, string>;
  price: string;
  compareAt: string;
  barcode: string;
  description: string;
  vatRate: string;
  maxPublicPrice: string;
  unitsPerCase: string;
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
  coldChain: boolean;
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
    price: "", compareAt: "", barcode: "", description: "", vatRate: "", maxPublicPrice: "", unitsPerCase: "", trackInventory: true, isActive: true, stock: null, initialStock: "0", ...base,
  };
}

export function rowFromVariant(v: AdminVariant): VariantRow {
  return {
    key: newKey(), id: v.id, sku: v.sku ?? "", options: { ...v.options }, price: v.price,
    compareAt: v.compare_at_price ?? "", barcode: v.barcode ?? "", description: v.description ?? "", vatRate: v.vat_rate ?? "",
    maxPublicPrice: v.max_public_price ?? "", unitsPerCase: v.units_per_case != null ? String(v.units_per_case) : "", trackInventory: v.track_inventory, isActive: v.is_active, stock: v.stock, initialStock: "0",
  };
}

export const emptyForm = (): ProductForm => ({
  name: "", category: "", brand: "", activeSubstance: "", laboratory: "", coldChain: false, isActive: true, isFeatured: false,
  optionNames: [], rows: [newRow([])], specs: [],
});

export function fromProduct(p: AdminProduct): ProductForm {
  return {
    name: p.name, category: p.category, brand: p.brand, activeSubstance: p.active_substance ?? "", laboratory: p.laboratory ?? "", coldChain: p.cold_chain ?? false, isActive: p.is_active, isFeatured: p.is_featured,
    optionNames: [...p.option_names], rows: p.variants.map(rowFromVariant),
    specs: Object.entries(p.specs ?? {}).map(([name, value]) => ({ key: newKey(), name, value: String(value) })),
  };
}

const trimmed = (options: Record<string, string>) => Object.fromEntries(Object.entries(options).map(([k, v]) => [k, v.trim()]));

export function productFields(f: ProductForm) {
  const specs: Record<string, string> = {};
  for (const s of f.specs) if (s.name.trim()) specs[s.name.trim()] = s.value.trim();
  return {
    name: f.name.trim(), category: f.category, brand: f.brand.trim(), active_substance: f.activeSubstance.trim(), laboratory: f.laboratory.trim(), cold_chain: f.coldChain, specs,
    is_active: f.isActive, is_featured: f.isFeatured,
  };
}

/** Campos de una variante (sin existencias: esas solo cambian con movimientos de inventario). */
export function variantFields(r: VariantRow) {
  return {
    sku: r.sku.trim(), options: trimmed(r.options), price: r.price.trim(),
    compare_at_price: r.compareAt.trim() === "" ? null : r.compareAt.trim(),
    barcode: r.barcode.trim(), description: r.description.trim(),
    vat_rate: r.vatRate.trim() === "" ? null : r.vatRate.trim(),
    max_public_price: r.maxPublicPrice.trim() === "" ? null : r.maxPublicPrice.trim(),
    units_per_case: r.unitsPerCase.trim() === "" ? null : Number(r.unitsPerCase),
    track_inventory: r.trackInventory, is_active: r.isActive,
  };
}

export const createVariantPayload = (r: VariantRow) => ({ ...variantFields(r), initial_stock: r.trackInventory ? Math.max(0, Math.floor(Number(r.initialStock) || 0)) : 0 });

export const optionsOf = (r: VariantRow) => trimmed(r.options);
export const sameOptions = (a: VariantRow, b: VariantRow) => JSON.stringify(sortKeys(optionsOf(a))) === JSON.stringify(sortKeys(optionsOf(b)));
const sortKeys = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

export const sameVariantFields = (a: VariantRow, b: VariantRow) =>
  a.sku.trim() === b.sku.trim() && a.price.trim() === b.price.trim() && a.compareAt.trim() === b.compareAt.trim() &&
  a.barcode.trim() === b.barcode.trim() && a.description.trim() === b.description.trim() && a.vatRate.trim() === b.vatRate.trim() &&
  a.maxPublicPrice.trim() === b.maxPublicPrice.trim() && a.unitsPerCase.trim() === b.unitsPerCase.trim() &&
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
    if (r.vatRate.trim() !== "" && (Number(r.vatRate) < 0 || Number(r.vatRate) > 100 || Number.isNaN(Number(r.vatRate)))) out.push(`Variante ${n}: la tasa de IVA debe estar entre 0 y 100.`);
    if (r.maxPublicPrice.trim() !== "" && (Number(r.maxPublicPrice) < 0 || Number.isNaN(Number(r.maxPublicPrice)))) out.push(`Variante ${n}: el precio máximo al público no es válido.`);
    if (r.unitsPerCase.trim() !== "" && (!Number.isInteger(Number(r.unitsPerCase)) || Number(r.unitsPerCase) < 1)) out.push(`Variante ${n}: la cantidad por corrugado debe ser un entero de 1 o más.`);
    if (f.optionNames.some((name) => !(r.options[name] ?? "").trim())) out.push(`Variante ${n}: completa todas las opciones.`);
    const sig = JSON.stringify(sortKeys(optionsOf(r)));
    if (seen.has(sig)) out.push(`Variante ${n}: repite las opciones de otra variante.`);
    seen.add(sig);
  });
  return out;
}
