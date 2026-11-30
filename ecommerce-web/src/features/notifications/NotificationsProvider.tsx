"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { notificationsApi } from "./api";

const POLL_MS = 60_000;

interface NotificationsValue {
  /** Avisos sin leer (para el número rojo de la campana). */
  unread: number;
  /** Vuelve a preguntar al servidor. */
  refresh: () => Promise<void>;
  /** Ajusta el contador al instante (al leer o borrar) sin esperar al servidor. */
  adjust: (delta: number) => void;
  clear: () => void;
}

const NotificationsContext = createContext<NotificationsValue | null>(null);

/**
 * Mantiene al día el contador de avisos sin leer: lo pide al entrar, cada minuto mientras la pestaña
 * está visible, y al volver a ella. Con tiendas pequeñas esto basta; no hace falta una conexión permanente.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const { count } = await notificationsApi.unreadCount();
      setUnread(count);
    } catch {
      /* sin red o sesión vencida: se conserva el número anterior */
    }
  }, []);

  useEffect(() => {
    if (status !== "authenticated") {
      setUnread(0);
      return;
    }
    void refresh();
    const tick = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [status, refresh]);

  const value = useMemo<NotificationsValue>(
    () => ({
      unread,
      refresh,
      adjust: (delta) => setUnread((n) => Math.max(0, n + delta)),
      clear: () => setUnread(0),
    }),
    [unread, refresh],
  );
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error("useNotifications debe usarse dentro de NotificationsProvider");
  return ctx;
}
