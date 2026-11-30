/** Forma de GET /api/tienda/config/. Es el contrato entre el backend y todo el front. */
export interface StoreConfig {
  name: string;
  slogan: string;
  description: string;
  logo: string | null;
  favicon: string | null;
  currency: "MXN" | "USD";
  contact: { email: string; phone: string; whatsapp: string; address: string };
  social: { facebook: string; instagram: string; tiktok: string };
  theme: ThemeConfig;
  modules: {
    reviews: boolean;
    coupons: boolean;
    guestCheckout: boolean;
    delivery: boolean;
    pickup: boolean;
    maintenance: boolean;
  };
  checkout: {
    shippingFlatRate: string;
    freeShippingFrom: string | null;
    minOrderAmount: string;
    /** Pago con tarjeta (Stripe): solo se ofrece si el servidor tiene sus claves. */
    card?: { enabled: boolean; publishableKey: string };
  };
  banners: Banner[];
}

export interface ThemeConfig {
  mode: "light" | "dark";
  primary: string;
  secondary: string;
  background: string;
  text: string;
  fontFamily: FontName;
  buttonRadius: number;
}

export type FontName =
  | "Roboto" | "Inter" | "Poppins" | "Montserrat" | "Open Sans" | "Lato" | "Nunito";

export interface Banner {
  id: number;
  title: string;
  subtitle: string;
  image: string;
  mobile_image: string | null;
  link_url: string;
  button_text: string;
}

/** Se usa si el backend no responde: la tienda sigue pintándose con un aspecto correcto. */
export const DEFAULT_STORE_CONFIG: StoreConfig = {
  name: "Mi tienda",
  slogan: "",
  description: "",
  logo: null,
  favicon: null,
  currency: "MXN",
  contact: { email: "", phone: "", whatsapp: "", address: "" },
  social: { facebook: "", instagram: "", tiktok: "" },
  theme: {
    mode: "light",
    primary: "#FFB400",
    secondary: "#F4511E",
    background: "#FFFFFF",
    text: "#1F2430",
    fontFamily: "Inter",
    buttonRadius: 12,
  },
  modules: {
    reviews: false, coupons: false, guestCheckout: false,
    delivery: true, pickup: true, maintenance: false,
  },
  checkout: { shippingFlatRate: "0.00", freeShippingFrom: null, minOrderAmount: "0.00", card: { enabled: false, publishableKey: "" } },
  banners: [],
};
