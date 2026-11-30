"use client";

import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v15-appRouter";
import { useMemo, type ReactNode } from "react";
import type { ThemeConfig } from "@/shared/config/store-config";
import { createStoreTheme } from "./createStoreTheme";

/** El tema se arma en el cliente (tiene funciones, no puede viajar del servidor): solo recibe la config. */
export function StoreThemeProvider({ theme, children }: { theme: ThemeConfig; children: ReactNode }) {
  const muiTheme = useMemo(() => createStoreTheme(theme), [theme]);
  return (
    <AppRouterCacheProvider options={{ enableCssLayer: true }}>
      <ThemeProvider theme={muiTheme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </AppRouterCacheProvider>
  );
}
