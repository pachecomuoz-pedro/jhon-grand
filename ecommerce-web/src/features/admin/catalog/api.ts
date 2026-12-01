import { api } from "@/shared/api/http";
import { fetchAll } from "@/shared/api/paginate";
import type { Paginated } from "@/shared/api/types";
import type { AdminCategory, AdminImage, AdminMovement, AdminProduct, AdminVariant } from "./types";

const BASE = "/api/catalogo/admin";

export interface ProductFilters {
  search?: string;
  category?: string;
  is_active?: string;
  page?: number;
}

export interface CategoryInput {
  name: string;
  parent: number | null;
  description: string;
  order: number;
  is_active: boolean;
}

/** Con imagen nueva va como formulario (multipart); sin ella, como JSON. */
function categoryBody(data: Partial<CategoryInput>, image?: File | null, imageActive?: File | null): FormData | Partial<CategoryInput> {
  if (!image && !imageActive) return data;
  const form = new FormData();
  for (const [k, v] of Object.entries(data)) form.append(k, v === null ? "" : String(v));
  if (image) form.append("image", image);
  if (imageActive) form.append("image_active", imageActive);
  return form;
}

export const catalogApi = {
  // Categorías
  categories: () => fetchAll<AdminCategory>(`${BASE}/categories/`),
  createCategory: (data: CategoryInput, image?: File | null, imageActive?: File | null) =>
    api<AdminCategory>(`${BASE}/categories/`, { method: "POST", body: categoryBody(data, image, imageActive) }),
  updateCategory: (id: number, data: Partial<CategoryInput>, image?: File | null, imageActive?: File | null) =>
    api<AdminCategory>(`${BASE}/categories/${id}/`, { method: "PATCH", body: categoryBody(data, image, imageActive) }),
  deleteCategory: (id: number) => api<void>(`${BASE}/categories/${id}/`, { method: "DELETE" }),

  // Productos
  products: (filters: ProductFilters = {}) => api<Paginated<AdminProduct>>(`${BASE}/products/`, { query: { ...filters } }),
  product: (id: number) => api<AdminProduct>(`${BASE}/products/${id}/`),
  createProduct: (data: Record<string, unknown>) => api<AdminProduct>(`${BASE}/products/`, { method: "POST", body: data }),
  updateProduct: (id: number, data: Record<string, unknown>) => api<AdminProduct>(`${BASE}/products/${id}/`, { method: "PATCH", body: data }),
  deleteProduct: (id: number) => api<void>(`${BASE}/products/${id}/`, { method: "DELETE" }),
  setOptions: (id: number, data: { option_names: string[]; variants: { id: number; options: Record<string, string> }[] }) =>
    api<AdminProduct>(`${BASE}/products/${id}/set-options/`, { method: "POST", body: data }),

  // Variantes
  createVariant: (data: Record<string, unknown>) => api<AdminVariant>(`${BASE}/variants/`, { method: "POST", body: data }),
  updateVariant: (id: number, data: Record<string, unknown>) => api<AdminVariant>(`${BASE}/variants/${id}/`, { method: "PATCH", body: data }),
  deleteVariant: (id: number) => api<void>(`${BASE}/variants/${id}/`, { method: "DELETE" }),

  // Imágenes (el archivo viaja como formulario)
  uploadImage: (productId: number, file: File, extra: { variant?: number | null; alt_text?: string; order?: number } = {}) => {
    const form = new FormData();
    form.append("product", String(productId));
    form.append("image", file);
    if (extra.variant) form.append("variant", String(extra.variant));
    if (extra.alt_text) form.append("alt_text", extra.alt_text);
    if (extra.order !== undefined) form.append("order", String(extra.order));
    return api<AdminImage>(`${BASE}/images/`, { method: "POST", body: form });
  },
  updateImage: (id: number, data: { variant?: number | null; alt_text?: string; order?: number }) =>
    api<AdminImage>(`${BASE}/images/${id}/`, { method: "PATCH", body: data }),
  deleteImage: (id: number) => api<void>(`${BASE}/images/${id}/`, { method: "DELETE" }),

  // Inventario (historial inmutable: solo se lista y se agrega)
  movements: (variantId: number) => api<Paginated<AdminMovement>>(`${BASE}/stock-movements/`, { query: { variant: variantId } }),
  createMovement: (data: { variant: number; quantity: number; reason: string; note: string }) =>
    api<AdminMovement>(`${BASE}/stock-movements/`, { method: "POST", body: data }),
};
