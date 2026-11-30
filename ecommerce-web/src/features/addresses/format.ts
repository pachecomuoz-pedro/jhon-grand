import type { AddressFields } from "./types";

/** «Calle #12 Int. 3, Colonia, C.P. 12345, Ciudad, Estado». Sirve también para la copia guardada en un pedido. */
export function formatAddress(a: Partial<AddressFields>): string {
  const street = [a.street, a.exterior_number && `#${a.exterior_number}`, a.interior_number && `Int. ${a.interior_number}`]
    .filter(Boolean)
    .join(" ");
  return [street, a.neighborhood, a.postal_code && `C.P. ${a.postal_code}`, a.city, a.state].filter(Boolean).join(", ");
}
