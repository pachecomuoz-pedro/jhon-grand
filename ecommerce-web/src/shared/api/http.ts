import { tokenStore } from "./tokens";

// Desarrollo: NEXT_PUBLIC_API_URL=http://localhost:8000. En Docker vale "same-origin": el navegador usa
// el mismo dominio de la tienda (el proxy envía /api/* al backend), así la imagen no depende del dominio.
const RAW_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const BASE = RAW_BASE === "same-origin" ? "" : RAW_BASE;

export class ApiError extends Error {
  constructor(public status: number, public data: unknown) {
    super(`API ${status}`);
  }
}

interface Options {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  /** false = nunca mandar el token (login, registro). Por defecto se manda si existe. */
  auth?: boolean;
  signal?: AbortSignal;
}

let refreshing: Promise<boolean> | null = null;

/** Renueva el access con el refresh. Una sola renovación a la vez aunque fallen varias peticiones. */
function refreshTokens(): Promise<boolean> {
  const refresh = tokenStore.getRefresh();
  if (!refresh) return Promise.resolve(false);
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${BASE}/api/auth/refresh/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh }),
        });
        if (res.ok) {
          const data = (await res.json()) as { access: string; refresh?: string };
          tokenStore.set(data.access, data.refresh ?? refresh);
          return true;
        }
        if (res.status === 400 || res.status === 401 || res.status === 403) tokenStore.clear();
        return false;
      } catch {
        return false; // sin red: no se cierra la sesión
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

function send(path: string, opts: Options, token: string | null): Promise<Response> {
  const url = new URL(path, BASE || (typeof window !== "undefined" ? window.location.origin : "http://localhost"));
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  // Con FormData (subir archivos) el navegador pone el Content-Type con su separador.
  if (opts.body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (token && opts.auth !== false) headers.Authorization = `Bearer ${token}`;
  return fetch(url, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
    signal: opts.signal,
  });
}

/** Cliente del navegador: manda el JWT y, si expiró, renueva y reintenta una vez. */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  let res = await send(path, opts, tokenStore.getAccess());
  if (res.status === 401 && opts.auth !== false && tokenStore.getRefresh()) {
    if (await refreshTokens()) res = await send(path, opts, tokenStore.getAccess());
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}
