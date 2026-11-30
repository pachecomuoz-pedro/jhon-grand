import type { FontName } from "@/shared/config/store-config";

const CSS_VAR: Record<FontName, string> = {
  Roboto: "--font-roboto",
  Inter: "--font-inter",
  Poppins: "--font-poppins",
  Montserrat: "--font-montserrat",
  "Open Sans": "--font-open-sans",
  Lato: "--font-lato",
  Nunito: "--font-nunito",
  Cinzel: "--font-cinzel",
};

/** Valor de font-family para el tema. Sin next/font: es seguro importarlo desde el cliente. */
export function fontStack(name: FontName): string {
  const variable = CSS_VAR[name] ?? CSS_VAR.Inter;
  return `var(${variable}), system-ui, -apple-system, "Segoe UI", sans-serif`;
}

/** Tipografía técnica (SKU, folios, lotes). La carga el layout con next/font. */
export const MONO_STACK = 'var(--font-roboto-mono), ui-monospace, SFMono-Regular, Menlo, monospace';
