import { alpha, createTheme, darken, lighten, type Theme } from "@mui/material/styles";
import type { ThemeConfig } from "@/shared/config/store-config";
import { LinkBehavior } from "./LinkBehavior";
import { fontStack } from "./fontStack";
import { tokens } from "./tokens";

const HEX = /^#[0-9a-fA-F]{6}$/;
const safe = (value: string, fallback: string) => (HEX.test(value) ? value : fallback);

/**
 * Fábrica ÚNICA del tema. Entrada: bloque `theme` de la configuración de la tienda.
 * Salida: tema de MUI completo. Ningún componente usa colores sueltos: todo sale de aquí.
 */
export function createStoreTheme(config: ThemeConfig): Theme {
  const dark = config.mode === "dark";
  const primary = safe(config.primary, "#FFB400");
  const secondary = safe(config.secondary, "#F4511E");
  const background = safe(config.background, dark ? "#14161B" : "#FFFFFF");
  const text = safe(config.text, dark ? "#F2F3F5" : tokens.neutral[900]);
  const { semantic, neutral, radius } = tokens;
  const buttonRadius = Math.min(Math.max(config.buttonRadius ?? 12, 0), 32);

  return createTheme({
    cssVariables: false,
    spacing: tokens.spacing,
    breakpoints: { values: { ...tokens.breakpoints } },
    shape: { borderRadius: radius.md },
    palette: {
      mode: dark ? "dark" : "light",
      // contrastThreshold alto: el texto sobre el botón (blanco/negro) se elige solo y siempre se lee.
      contrastThreshold: 4.5,
      primary: { main: primary },
      secondary: { main: secondary },
      success: { main: semantic.success },
      warning: { main: semantic.warning },
      error: { main: semantic.error },
      info: { main: semantic.info },
      promo: { main: semantic.promo },
      background: {
        default: background,
        paper: dark ? lighten(background, 0.06) : "#FFFFFF",
        subtle: dark ? lighten(background, 0.1) : neutral[50],
      },
      text: {
        primary: text,
        secondary: dark ? alpha(text, 0.7) : neutral[700],
        disabled: dark ? alpha(text, 0.4) : neutral[500],
      },
      divider: dark ? alpha("#FFFFFF", 0.12) : neutral[200],
      // Tinte suave de la marca para fondos de chips, hovers, secciones destacadas.
      brandTint: dark ? alpha(primary, 0.18) : alpha(primary, 0.12),
    },
    typography: {
      fontFamily: fontStack(config.fontFamily),
      h1: { fontWeight: 800, fontSize: "2.25rem", lineHeight: 1.15, letterSpacing: "-0.02em" },
      h2: { fontWeight: 800, fontSize: "1.75rem", lineHeight: 1.2, letterSpacing: "-0.015em" },
      h3: { fontWeight: 700, fontSize: "1.375rem", lineHeight: 1.25 },
      h4: { fontWeight: 700, fontSize: "1.125rem", lineHeight: 1.3 },
      h5: { fontWeight: 700, fontSize: "1rem" },
      h6: { fontWeight: 700, fontSize: "0.9375rem" },
      subtitle1: { fontWeight: 600 },
      button: { fontWeight: 700, textTransform: "none", letterSpacing: 0 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: { body: { WebkitFontSmoothing: "antialiased" } },
      },
      MuiButtonBase: { defaultProps: { LinkComponent: LinkBehavior } },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: buttonRadius, paddingInline: 20, minHeight: 40 },
          sizeLarge: { minHeight: 48, fontSize: "1rem" },
          sizeSmall: { minHeight: 32 },
        },
      },
      MuiIconButton: { styleOverrides: { root: { borderRadius: buttonRadius } } },
      MuiTextField: { defaultProps: { variant: "outlined", size: "medium" } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: buttonRadius,
            backgroundColor: dark ? "transparent" : "#FFFFFF",
          },
        },
      },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: radius.lg,
            border: `1px solid ${theme.palette.divider}`,
            boxShadow: tokens.shadow.card,
          }),
        },
      },
      MuiPaper: { styleOverrides: { rounded: { borderRadius: radius.lg } } },
      MuiChip: {
        styleOverrides: { root: { borderRadius: radius.pill, fontWeight: 600 } },
      },
      MuiDialog: { styleOverrides: { paper: { borderRadius: radius.xl } } },
      MuiAppBar: {
        defaultProps: { elevation: 0, color: "inherit" },
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundColor: theme.palette.background.paper,
            borderBottom: `1px solid ${theme.palette.divider}`,
          }),
        },
      },
      MuiLinearProgress: {
        styleOverrides: { root: { borderRadius: radius.pill, height: 8 } },
      },
      MuiLink: { defaultProps: { underline: "hover", component: LinkBehavior } },
      MuiAvatar: {
        styleOverrides: {
          img: {
            objectFit: "contain",
          },
        },
      },
    },
  });
}

/** Útil para estados hover de botones de marca sin colores sueltos. */
export const hoverOf = (color: string) => darken(color, 0.08);
