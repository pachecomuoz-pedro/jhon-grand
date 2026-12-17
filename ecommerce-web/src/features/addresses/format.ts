import type { AddressFields } from "./types";

/** «Calle #12 Int. 3, Colonia, C.P. 12345, Ciudad, Estado». Sirve también para la copia guardada en un pedido. */
export function formatAddress(a: Partial<AddressFields>): string {
  const street = [a.street, a.exterior_number && `#${a.exterior_number}`, a.interior_number && `Int. ${a.interior_number}`]
    .filter(Boolean)
    .join(" ");
  return [street, a.neighborhood, a.postal_code && `C.P. ${a.postal_code}`, a.city, a.state].filter(Boolean).join(", ");
}

/** Enlace para abrir la ubicación guardada en Google Maps (si la dirección trae coordenadas). */
export function mapsUrl(a: { latitude?: string | null; longitude?: string | null }): string | null {
  return a.latitude && a.longitude ? `https://www.google.com/maps/search/?api=1&query=${a.latitude},${a.longitude}` : null;
}
