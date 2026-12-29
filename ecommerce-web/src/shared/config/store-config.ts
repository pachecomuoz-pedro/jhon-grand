/** Forma de GET /api/tienda/config/. Es el contrato entre el backend y todo el front. */
export interface StoreConfig {
  name: string;
  slogan: string;
  description: string;
  logo: string | null;
  /** Logo para fondos oscuros (encabezado y pie oscuros). */
  logo_dark: string | null;
  favicon: string | null;
  currency: "MXN" | "USD";
  contact: { email: string; phone: string; whatsapp: string; address: string; hours: string; serviceArea: string };
  seo: { homeTitle: string; homeDescription: string; catalogTitle: string; catalogDescription: string; categorySuffix: string; image: string | null; analyticsId: string; searchConsole: string };
  social: { facebook: string; instagram: string; tiktok: string };
  theme: ThemeConfig;
  modules: {
    reviews: boolean;
    coupons: boolean;
    guestCheckout: boolean;
    delivery: boolean;
    pickup: boolean;
    maintenance: boolean;
    /** Tienda B2B: los clientes nuevos suben documentos y esperan aprobación. */
    customerApproval: boolean;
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
  /** Tipografía de titulares (si no hay, la misma que el texto). */
  headingFont: FontName;
  /** `dark`: encabezado y pie con el color del texto como fondo. */
  headerStyle: "light" | "dark";
  buttonRadius: number;
}

export type FontName =
  | "Roboto" | "Inter" | "Poppins" | "Montserrat" | "Open Sans" | "Lato" | "Nunito" | "Cinzel";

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
  logo_dark: null,
  favicon: null,
  currency: "MXN",
  contact: { email: "", phone: "", whatsapp: "", address: "", hours: "", serviceArea: "" },
  seo: { homeTitle: "", homeDescription: "", catalogTitle: "", catalogDescription: "", categorySuffix: "", image: null, analyticsId: "", searchConsole: "" },
  social: { facebook: "", instagram: "", tiktok: "" },
  theme: {
    mode: "light",
    primary: "#FFB400",
    secondary: "#F4511E",
    background: "#FFFFFF",
    text: "#1F2430",
    fontFamily: "Inter",
    headingFont: "Inter",
    headerStyle: "light",
    buttonRadius: 12,
  },
  modules: {
    reviews: false, coupons: false, guestCheckout: false,
    delivery: true, pickup: true, maintenance: false, customerApproval: false,
  },
  checkout: { shippingFlatRate: "0.00", freeShippingFrom: null, minOrderAmount: "0.00", card: { enabled: false, publishableKey: "" } },
  banners: [],
};
