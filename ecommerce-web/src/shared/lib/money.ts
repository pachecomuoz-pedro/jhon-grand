/** Formatea un monto que llega del API como texto ("199.00") con la moneda de la tienda. */
export function formatMoney(value: string | number, currency: string = "MXN"): string {
  const n = typeof value === "string" ? Number(value) : value;
  return new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(Number.isFinite(n) ? n : 0);
}
