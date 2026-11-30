"use client";

import Box from "@mui/material/Box";
import { ThemeProvider, type SxProps, type Theme } from "@mui/material/styles";
import { useMemo, type ReactNode } from "react";
import type { ThemeConfig } from "@/shared/config/store-config";
import { createStoreTheme } from "./createStoreTheme";

/**
 * Pinta a sus hijos sobre el fondo oscuro de la marca (encabezado y pie cuando `headerStyle` es «dark»).
 * Adentro todo usa el tema oscuro, así que botones, buscador e íconos se leen solos.
 */
export function DarkSurface({ theme, component = "div", sx, children }: { theme: ThemeConfig; component?: "div" | "footer"; sx?: SxProps<Theme>; children: ReactNode }) {
  const muiTheme = useMemo(() => createStoreTheme(theme, "dark"), [theme]);
  return (
    <ThemeProvider theme={muiTheme}>
      <Box component={component} sx={[{ bgcolor: "background.default", color: "text.primary" }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>{children}</Box>
    </ThemeProvider>
  );
}
