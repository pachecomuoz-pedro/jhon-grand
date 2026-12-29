"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { buyBlockReason } from "@/features/auth/types";
import { errorMessage } from "@/shared/api/errors";
import { cartApi } from "./api";
import { guestCart } from "./guestCart";
import type { Cart, CartLine, GuestEntry, GuestSnapshot } from "./types";

interface CartValue {
  /** Carrito del servidor (solo con sesión). */
  cart: Cart | null;
  /** Líneas ya unificadas (invitado o cliente) para pintar la pantalla. */
  lines: CartLine[];
  /** Unidades totales: globo del encabezado. */
  count: number;
  subtotal: number;
  /** Descuento en pesos de la promoción aplicada (0 si no hay o si es un regalo). */
  discountAmount: number;
  hasIssues: boolean;
  /** Motivo por el que la cuenta aún no puede comprar ("" si puede). */
  buyBlock: string;
  /** true mientras no se sabe todavía qué hay en el carrito. */
  loading: boolean;
  loadError: string;
  reload: () => void;
  add: (variantId: number, quantity?: number, snapshot?: GuestSnapshot) => Promise<void>;
  setQuantity: (line: CartLine, quantity: number) => Promise<void>;
  remove: (line: CartLine) => Promise<void>;
  clear: () => Promise<void>;
  setCart: (cart: Cart) => void;
}

const CartContext = createContext<CartValue | null>(null);

function linesFromCart(cart: Cart): CartLine[] {
  return cart.items.map((i) => ({
    key: `s${i.id}`,
    variantId: i.variant.id,
    itemId: i.id,
    name: i.product.name,
    slug: i.product.slug,
    image: i.product.image,
    options: i.variant.options,
    quantity: i.quantity,
    unitPrice: i.unit_price,
    lineTotal: i.line_total,
    issue: i.issue,
  }));
}

function linesFromGuest(entries: GuestEntry[]): CartLine[] {
  return entries.map((e) => {
    const price = Number(e.snapshot?.price ?? 0);
    return {
      key: `g${e.variant}`,
      variantId: e.variant,
      itemId: null,
      name: e.snapshot?.name ?? "Producto",
      slug: e.snapshot?.slug ?? "",
      image: e.snapshot?.image ?? null,
      options: e.snapshot?.options ?? {},
      quantity: e.quantity,
      unitPrice: price.toFixed(2),
      lineTotal: (price * e.quantity).toFixed(2),
      issue: null,
    };
  });
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [guest, setGuest] = useState<GuestEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setGuest(guestCart.read());
    setHydrated(true);
  }, []);

  // Al iniciar sesión: une el carrito de invitado con el de la cuenta. Al salir: limpia el del servidor.
  const userId = user?.id;
  useEffect(() => {
    if (status === "anonymous") {
      setCart(null);
      setLoadError("");
      return;
    }
    if (status !== "authenticated") return;
    let cancelled = false;
    const entries = guestCart.read();
    setLoadError("");
    (entries.length ? cartApi.merge(entries) : cartApi.get())
      .then((c) => {
        if (cancelled) return;
        if (entries.length) {
          guestCart.clear();
          setGuest([]);
        }
        setCart(c);
      })
      .catch((e) => {
        if (!cancelled) setLoadError(errorMessage(e, "No se pudo cargar tu carrito."));
      });
    return () => {
      cancelled = true;
    };
  }, [status, userId, attempt]);

  const authed = status === "authenticated";

  const writeGuest = (next: GuestEntry[]) => {
    guestCart.write(next);
    setGuest(next);
  };

  const add = useCallback(
    async (variantId: number, quantity = 1, snapshot?: GuestSnapshot) => {
      if (authed) {
        setCart(await cartApi.add(variantId, quantity));
        return;
      }
      const next = guestCart.read();
      const found = next.find((e) => e.variant === variantId);
      if (found) {
        found.quantity += quantity;
        if (snapshot) found.snapshot = snapshot;
      } else next.push({ variant: variantId, quantity, snapshot });
      writeGuest(next);
    },
    [authed],
  );

  const setQuantity = useCallback(
    async (line: CartLine, quantity: number) => {
      if (authed && line.itemId !== null) {
        setCart(await cartApi.setQuantity(line.itemId, quantity));
        return;
      }
      writeGuest(guestCart.read().map((e) => (e.variant === line.variantId ? { ...e, quantity } : e)));
    },
    [authed],
  );

  const remove = useCallback(
    async (line: CartLine) => {
      if (authed && line.itemId !== null) {
        setCart(await cartApi.remove(line.itemId));
        return;
      }
      writeGuest(guestCart.read().filter((e) => e.variant !== line.variantId));
    },
    [authed],
  );

  const clear = useCallback(async () => {
    if (authed) setCart(await cartApi.clear());
    else {
      guestCart.clear();
      setGuest([]);
    }
  }, [authed]);

  const lines = useMemo(() => (authed ? (cart ? linesFromCart(cart) : []) : linesFromGuest(guest)), [authed, cart, guest]);
  const count = authed ? (cart?.item_count ?? 0) : guest.reduce((n, e) => n + e.quantity, 0);
  const subtotal = authed ? Number(cart?.subtotal ?? 0) : lines.reduce((n, l) => n + Number(l.lineTotal), 0);
  const discountAmount = authed ? Number(cart?.discount?.amount ?? 0) + Number(cart?.price_discount?.amount ?? 0) : 0;
  const loading = !hydrated || status === "loading" || (authed && !cart && !loadError);
  const hasIssues = authed ? !!cart?.has_issues : false;
  const buyBlock = authed ? buyBlockReason(user) : "";
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  const value = useMemo<CartValue>(
    () => ({ cart, lines, count, subtotal, discountAmount, hasIssues, buyBlock, loading, loadError, reload, add, setQuantity, remove, clear, setCart }),
    [cart, lines, count, subtotal, discountAmount, hasIssues, buyBlock, loading, loadError, reload, add, setQuantity, remove, clear],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de <CartProvider>");
  return ctx;
}
