const BRANDS: Record<string, string> = {
  visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover",
  diners: "Diners Club", jcb: "JCB", unionpay: "UnionPay",
};

export const brandName = (brand: string): string => BRANDS[brand] ?? (brand ? brand[0].toUpperCase() + brand.slice(1) : "Tarjeta");
export const cardTitle = (c: { brand: string; last4: string }): string => `${brandName(c.brand)} •••• ${c.last4}`;
export const expiry = (month: number, year: number): string => `${String(month).padStart(2, "0")}/${year}`;
