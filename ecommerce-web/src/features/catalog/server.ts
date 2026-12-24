import "server-only";
import { serverGet } from "@/shared/api/server";
import type { Category, Paginated, ProductDetail, ProductListItem, ProductQuery } from "./types";

const BASE = "/api/catalogo";

export async function getRootCategories(): Promise<Category[]> {
  return (await serverGet<Category[]>(`${BASE}/categories/`, { parent: "root" })) ?? [];
}

export const getCategory = (slug: string) => serverGet<Category>(`${BASE}/categories/${encodeURIComponent(slug)}/`);

/** Todas las categorías activas (para el sitemap). */
export async function getCategories(): Promise<Category[]> {
  return (await serverGet<Category[]>(`${BASE}/categories/`)) ?? [];
}

export async function getSubcategories(slug: string): Promise<Category[]> {
  return (await serverGet<Category[]>(`${BASE}/categories/`, { parent: slug })) ?? [];
}

export async function getProducts(query: ProductQuery = {}): Promise<Paginated<ProductListItem>> {
  const empty: Paginated<ProductListItem> = { count: 0, next: null, previous: null, results: [] };
  return (await serverGet<Paginated<ProductListItem>>(`${BASE}/products/`, { ...query })) ?? empty;
}

/** Listados y búsqueda: una tarjeta por variante («Actron 400 mg 10 cápsulas»), no por producto. */
export async function getVariantCards(query: ProductQuery = {}): Promise<Paginated<ProductListItem>> {
  const empty: Paginated<ProductListItem> = { count: 0, next: null, previous: null, results: [] };
  return (await serverGet<Paginated<ProductListItem>>(`${BASE}/products/variant-cards/`, { ...query })) ?? empty;
}

export const getProduct = (slug: string) => serverGet<ProductDetail>(`${BASE}/products/${encodeURIComponent(slug)}/`);

/** Toma de la URL solo los filtros que el API entiende (y descarta el resto). */
export function queryFromParams(params: Record<string, string | string[] | undefined>): ProductQuery {
  const one = (k: string) => (Array.isArray(params[k]) ? params[k]![0] : (params[k] as string | undefined)) || undefined;
  return {
    search: one("q"),
    min_price: one("min_price"),
    max_price: one("max_price"),
    featured: one("featured"),
    ordering: one("ordering"),
    page: one("page"),
  };
}
