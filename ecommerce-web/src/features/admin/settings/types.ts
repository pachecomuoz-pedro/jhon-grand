import type { FontName } from "@/shared/config/store-config";

/** Respuesta de GET /api/tienda/admin/config/ (campos del modelo, planos). */
export interface StoreSettings {
  name: string; slogan: string; description: string;
  logo: string | null; logo_dark: string | null; favicon: string | null; seo_image: string | null;
  seo_home_title: string; seo_home_description: string; seo_catalog_title: string; seo_catalog_description: string; seo_category_suffix: string;
  business_hours: string; service_area: string; analytics_id: string; search_console_token: string;
  contact_email: string; contact_phone: string; whatsapp: string; address: string;
  facebook_url: string; instagram_url: string; tiktok_url: string;
  primary_color: string; secondary_color: string; background_color: string; text_color: string;
  theme_mode: "light" | "dark"; font_family: FontName; heading_font: FontName | ""; header_style: "light" | "dark"; brand_locked: boolean; button_radius: number; currency: "MXN" | "USD";
  shipping_flat_rate: string; free_shipping_threshold: string | null; min_order_amount: string; low_stock_threshold: number;
  enable_reviews: boolean; enable_coupons: boolean; enable_guest_checkout: boolean;
  enable_abandoned_cart: boolean; abandoned_cart_hours: number;
  enable_delivery: boolean; enable_pickup: boolean; maintenance_mode: boolean; require_customer_approval: boolean;
}

export interface AdminBanner {
  id: number; title: string; subtitle: string;
  image: string; mobile_image: string | null;
  link_url: string; button_text: string; order: number; is_active: boolean;
  starts_at: string | null; ends_at: string | null;
}
