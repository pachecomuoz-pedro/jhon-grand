import type { StoreConfig, ThemeConfig } from "@/shared/config/store-config";
import type { StoreSettings } from "./types";

/** Borrador editable: lo mismo que el servidor, con números como texto y los archivos pendientes. */
export interface Draft extends Omit<StoreSettings, "logo" | "logo_dark" | "favicon" | "seo_image" | "button_radius" | "free_shipping_threshold"> {
  button_radius: number;
  free_shipping_threshold: string;
  logoFile: File | null;
  removeLogo: boolean;
  logoDarkFile: File | null;
  removeLogoDark: boolean;
  faviconFile: File | null;
  removeFavicon: boolean;
  seoImageFile: File | null;
  removeSeoImage: boolean;
}

export const draftFrom = (s: StoreSettings): Draft => {
  const { logo: _l, logo_dark: _ld, favicon: _f, seo_image: _si, ...rest } = s;
  return { ...rest, free_shipping_threshold: s.free_shipping_threshold ?? "", logoFile: null, removeLogo: false, logoDarkFile: null, removeLogoDark: false, faviconFile: null, removeFavicon: false, seoImageFile: null, removeSeoImage: false };
};

const FILE_KEYS = new Set(["logoFile", "faviconFile", "removeLogo", "removeFavicon", "logoDarkFile", "removeLogoDark", "seoImageFile", "removeSeoImage", "brand_locked"]);

export function toFormData(d: Draft): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(d)) {
    if (FILE_KEYS.has(key)) continue;
    form.append(key, typeof value === "boolean" ? String(value) : String(value ?? ""));
  }
  if (d.logoFile) form.append("logo", d.logoFile);
  else if (d.removeLogo) form.append("remove_logo", "true");
  if (d.logoDarkFile) form.append("logo_dark", d.logoDarkFile);
  else if (d.removeLogoDark) form.append("remove_logo_dark", "true");
  if (d.faviconFile) form.append("favicon", d.faviconFile);
  else if (d.removeFavicon) form.append("remove_favicon", "true");
  if (d.seoImageFile) form.append("seo_image", d.seoImageFile);
  else if (d.removeSeoImage) form.append("remove_seo_image", "true");
  return form;
}

/** ¿Hay algo distinto de lo guardado? */
export function isDirty(d: Draft, saved: Draft): boolean {
  if (d.logoFile || d.faviconFile || d.logoDarkFile || d.removeLogo || d.removeFavicon || d.removeLogoDark || d.seoImageFile || d.removeSeoImage) return true;
  const strip = ({ logoFile: _a, faviconFile: _b, removeLogo: _c, removeFavicon: _d, logoDarkFile: _e, removeLogoDark: _g, seoImageFile: _h, removeSeoImage: _i, ...rest }: Draft) => JSON.stringify(rest);
  return strip(d) !== strip(saved);
}

export const themeOf = (d: Draft): ThemeConfig => ({
  mode: d.theme_mode, primary: d.primary_color, secondary: d.secondary_color,
  background: d.background_color, text: d.text_color, fontFamily: d.font_family, headingFont: d.heading_font || d.font_family, headerStyle: d.header_style, buttonRadius: d.button_radius,
});

export const PRESETS: { name: string; primary: string; secondary: string; background: string; text: string; mode: "light" | "dark" }[] = [
  { name: "Ámbar", primary: "#FFB400", secondary: "#F4511E", background: "#FFFFFF", text: "#1F2430", mode: "light" },
  { name: "Océano", primary: "#1976D2", secondary: "#00ACC1", background: "#FFFFFF", text: "#1F2430", mode: "light" },
  { name: "Bosque", primary: "#2E7D32", secondary: "#F9A825", background: "#FAFAF5", text: "#1B2A1E", mode: "light" },
  { name: "Rosa", primary: "#D81B60", secondary: "#6A1B9A", background: "#FFFFFF", text: "#2A1A22", mode: "light" },
  { name: "Noche", primary: "#7C4DFF", secondary: "#00E5FF", background: "#14161B", text: "#F2F3F5", mode: "dark" },
];

/** Config pública simulada con los valores del borrador (para el preview). */
export function previewStore(d: Draft, logoUrl: string | null): Pick<StoreConfig, "name" | "slogan" | "description" | "currency" | "contact" | "social" | "modules"> & { logo: string | null; freeFrom: number; shipping: number } {
  return {
    name: d.name || "Mi tienda", slogan: d.slogan, description: d.description, currency: d.currency, logo: logoUrl,
    contact: { email: d.contact_email, phone: d.contact_phone, whatsapp: d.whatsapp, address: d.address, hours: d.business_hours, serviceArea: d.service_area },
    social: { facebook: d.facebook_url, instagram: d.instagram_url, tiktok: d.tiktok_url },
    modules: { reviews: d.enable_reviews, coupons: d.enable_coupons, guestCheckout: d.enable_guest_checkout, delivery: d.enable_delivery, pickup: d.enable_pickup, maintenance: d.maintenance_mode, customerApproval: d.require_customer_approval },
    freeFrom: Number(d.free_shipping_threshold) || 0,
    shipping: Number(d.shipping_flat_rate) || 0,
  };
}
