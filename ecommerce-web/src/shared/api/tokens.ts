const ACCESS = "auth.access";
const REFRESH = "auth.refresh";
export const AUTH_EVENT = "auth:changed";

function read(key: string): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Guarda los tokens en el navegador. (Endurecimiento futuro: cookies httpOnly vía Next.) */
export const tokenStore = {
  getAccess: () => read(ACCESS),
  getRefresh: () => read(REFRESH),
  set(access: string, refresh: string) {
    try {
      window.localStorage.setItem(ACCESS, access);
      window.localStorage.setItem(REFRESH, refresh);
    } catch {}
  },
  clear() {
    try {
      window.localStorage.removeItem(ACCESS);
      window.localStorage.removeItem(REFRESH);
    } catch {}
    if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_EVENT));
  },
};
