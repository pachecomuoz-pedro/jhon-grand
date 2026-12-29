"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AUTH_EVENT, tokenStore } from "@/shared/api/tokens";
import { authApi } from "./api";
import { isStaff, type RegisterData, type User } from "./types";

type Status = "loading" | "authenticated" | "anonymous";

interface AuthValue {
  user: User | null;
  status: Status;
  isStaff: boolean;
  /** Actualiza el usuario en memoria (después de editar el perfil). */
  setUser: (user: User) => void;
  login: (email: string, password: string) => Promise<User>;
  register: (data: RegisterData | FormData) => Promise<User>;
  googleLogin: (idToken: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  // Al abrir la página: si hay tokens guardados, recupera al usuario.
  useEffect(() => {
    if (!tokenStore.getAccess() && !tokenStore.getRefresh()) {
      setStatus("anonymous");
      return;
    }
    authApi
      .me()
      .then((u) => {
        setUser(u);
        setStatus("authenticated");
      })
      .catch(() => {
        setUser(null);
        setStatus("anonymous");
      });
  }, []);

  // Si el cliente HTTP no pudo renovar la sesión, se cierra aquí.
  useEffect(() => {
    const onCleared = () => {
      if (!tokenStore.getRefresh()) {
        setUser(null);
        setStatus("anonymous");
      }
    };
    window.addEventListener(AUTH_EVENT, onCleared);
    return () => window.removeEventListener(AUTH_EVENT, onCleared);
  }, []);

  const start = useCallback((session: { access: string; refresh: string; user: User }) => {
    tokenStore.set(session.access, session.refresh);
    setUser(session.user);
    setStatus("authenticated");
    return session.user;
  }, []);

  const login = useCallback(async (email: string, password: string) => start(await authApi.login(email, password)), [start]);
  const register = useCallback(async (data: RegisterData | FormData) => start(await authApi.register(data)), [start]);
  const googleLogin = useCallback(async (idToken: string) => start(await authApi.googleLogin(idToken)), [start]);

  const logout = useCallback(async () => {
    const refresh = tokenStore.getRefresh();
    try {
      if (refresh) await authApi.logout(refresh);
    } catch {
      // aunque falle en el servidor, la sesión local se cierra
    }
    tokenStore.clear();
    setUser(null);
    setStatus("anonymous");
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ user, status, isStaff: isStaff(user), setUser, login, register, googleLogin, logout }),
    [user, status, login, register, googleLogin, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
