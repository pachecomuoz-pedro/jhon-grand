"use client";

import { Elements } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useMemo, type ReactNode } from "react";

// loadStripe se llama una sola vez por clave (cargar Stripe.js varias veces da advertencias).
const cache = new Map<string, Promise<Stripe | null>>();
function getStripe(key: string): Promise<Stripe | null> {
  let promise = cache.get(key);
  if (!promise) {
    promise = loadStripe(key, { locale: "es" });
    cache.set(key, promise);
  }
  return promise;
}

export function StripeProvider({ publishableKey, children }: { publishableKey: string; children: ReactNode }) {
  const stripe = useMemo(() => getStripe(publishableKey), [publishableKey]);
  return <Elements stripe={stripe}>{children}</Elements>;
}
