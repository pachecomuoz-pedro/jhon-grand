import { ApiError } from "./http";

type Json = Record<string, unknown>;
const asText = (v: unknown): string => (Array.isArray(v) ? v.map(String).join(" ") : String(v));

/** Mensaje legible para mostrar al cliente a partir de cualquier error del API. */
export function errorMessage(e: unknown, fallback = "Ocurrió un error. Intenta de nuevo."): string {
  if (e instanceof ApiError) {
    const d = e.data;
    if (typeof d === "string") return d;
    if (d && typeof d === "object") {
      const obj = d as Json;
      if (obj.detail) return asText(obj.detail);
      const first = Object.values(obj)[0];
      if (first) return asText(first);
    }
    return fallback;
  }
  if (e instanceof TypeError) return "No se pudo conectar con el servidor.";
  return fallback;
}

/** Errores por campo ({email: "..."}) para pintarlos junto a cada input. */
export function fieldErrors(e: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (e instanceof ApiError && e.data && typeof e.data === "object") {
    for (const [k, v] of Object.entries(e.data as Json)) if (k !== "detail") out[k] = asText(v);
  }
  return out;
}

/** Todos los mensajes de un error de negocio ({"detail": ["...", "..."]}) para mostrarlos en lista. */
export function errorMessages(e: unknown, fallback = "Ocurrió un error. Intenta de nuevo."): string[] {
  if (e instanceof ApiError && e.data && typeof e.data === "object") {
    const detail = (e.data as Json).detail;
    if (Array.isArray(detail)) return detail.map(String);
  }
  return [errorMessage(e, fallback)];
}

const FIELD_LABELS: Record<string, string> = {
  name: "Nombre", category: "Categoría", brand: "Marca", description: "Descripción", specs: "Características",
  option_names: "Opciones", variants: "Variantes", options: "Opciones", price: "Precio", compare_at_price: "Precio anterior",
  sku: "SKU", initial_stock: "Stock inicial", parent: "Categoría padre", order: "Orden", image: "Imagen",
  quantity: "Cantidad", reason: "Motivo", note: "Nota", alt_text: "Texto alternativo", variant: "Variante",
  primary_color: "Color principal", secondary_color: "Color secundario", background_color: "Fondo", text_color: "Texto",
  button_radius: "Redondez de botones", logo: "Logo", favicon: "Ícono", contact_email: "Correo", contact_phone: "Teléfono",
  shipping_flat_rate: "Costo de envío", free_shipping_threshold: "Envío gratis desde", min_order_amount: "Pedido mínimo",
  title: "Título", subtitle: "Subtítulo", link_url: "Enlace", button_text: "Texto del botón", starts_at: "Visible desde", ends_at: "Visible hasta",
  role: "Rol", password: "Contraseña", first_name: "Nombre", last_name: "Apellidos", phone: "Teléfono", email: "Correo", is_active: "Activo",
  facebook_url: "Facebook", instagram_url: "Instagram", tiktok_url: "TikTok", font_family: "Tipografía", currency: "Moneda",
};

/** Aplana cualquier error del API (anidado o no) en líneas legibles: «Precio: ...». */
export function errorLines(e: unknown, fallback = "Ocurrió un error. Intenta de nuevo."): string[] {
  if (!(e instanceof ApiError)) return [errorMessage(e, fallback)];
  const walk = (value: unknown, label: string): string[] => {
    if (typeof value === "string") return [label ? `${label}: ${value}` : value];
    if (Array.isArray(value)) {
      return value.flatMap((item, i) =>
        item && typeof item === "object" && !Array.isArray(item) ? walk(item, `${label} ${i + 1}`.trim()) : walk(item, label),
      );
    }
    if (value && typeof value === "object") {
      return Object.entries(value as Json).flatMap(([k, v]) =>
        k === "detail" || k === "non_field_errors" ? walk(v, label) : walk(v, FIELD_LABELS[k] ?? k),
      );
    }
    return [];
  };
  const lines = walk(e.data, "");
  return lines.length ? lines : [fallback];
}
