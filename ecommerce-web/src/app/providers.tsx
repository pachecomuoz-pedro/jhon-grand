"use client";

import type { ReactNode } from "react";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { CartProvider } from "@/features/cart/CartProvider";
import { NotificationsProvider } from "@/features/notifications/NotificationsProvider";
import type { ThemeConfig } from "@/shared/config/store-config";
import { StoreThemeProvider } from "@/shared/theme/StoreThemeProvider";

/** Todo lo global de la app, en orden: tema → sesión → avisos → carrito. */
export function Providers({ theme, children }: { theme: ThemeConfig; children: ReactNode }) {
  return (
    <StoreThemeProvider theme={theme}>
      <AuthProvider>
        <NotificationsProvider>
          <CartProvider>{children}</CartProvider>
        </NotificationsProvider>
      </AuthProvider>
    </StoreThemeProvider>
  );
}
