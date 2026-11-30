/**
 * Tokens FIJOS del sistema de diseño: lo que NO cambia entre tiendas.
 * Lo que sí cambia (color de marca, fondo, tipografía, redondez) viene de la configuración
 * y se aplica en createStoreTheme.ts. Para tocar el aspecto global se edita solo este archivo.
 */
export const tokens = {
  /** Colores de significado: iguales en todas las tiendas para que el cliente los reconozca. */
  semantic: {
    success: "#1E9E5A", // entrega rápida, pagado, en existencia
    warning: "#E8890C", // pocas piezas, pendiente
    error: "#D93A3A",   // agotado, errores
    info: "#2F6FDE",    // información neutra
    promo: "#7B3FD1",   // envío gratis, ofertas
  },
  /** Escala neutra (grises ligeramente cálidos) para bordes, fondos suaves y texto secundario. */
  neutral: {
    50: "#F7F7F5", 100: "#EFEFEC", 200: "#E2E2DE", 300: "#CFCFCA",
    500: "#7C7F86", 700: "#4A4D55", 900: "#1F2430",
  },
  radius: { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 },
  /** Espacio base de MUI = 8 px: theme.spacing(2) = 16 px. */
  spacing: 8,
  breakpoints: { xs: 0, sm: 600, md: 900, lg: 1200, xl: 1536 },
  shadow: {
    card: "0 1px 2px rgba(16,24,40,.06), 0 1px 3px rgba(16,24,40,.08)",
    hover: "0 8px 24px rgba(16,24,40,.12)",
    overlay: "0 16px 48px rgba(16,24,40,.18)",
  },
  /** Ancho máximo del contenido de la tienda. */
  containerMaxWidth: 1280,
} as const;
