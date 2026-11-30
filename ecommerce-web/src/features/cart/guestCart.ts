import type { GuestEntry } from "./types";

const KEY = "cart.guest";

export const guestCart = {
  read(): GuestEntry[] {
    try {
      const raw = window.localStorage.getItem(KEY);
      const list = raw ? (JSON.parse(raw) as GuestEntry[]) : [];
      return Array.isArray(list) ? list.filter((e) => e.variant > 0 && e.quantity > 0) : [];
    } catch {
      return [];
    }
  },
  write(entries: GuestEntry[]) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(entries));
    } catch {}
  },
  clear() {
    try {
      window.localStorage.removeItem(KEY);
    } catch {}
  },
};
