import type { User } from "@/features/auth/types";

/** Secciones del panel y qué roles entran a cada una (el servidor revisa los permisos reales; esto solo ordena el menú). */
export type Section = "orders" | "catalog" | "settings" | "payments" | "notifications" | "promotions" | "inventory" | "customers" | "credits" | "applications";

const ROLES: Record<Section, string[]> = {
  orders: ["Administrador", "Encargado de pedidos"],
  catalog: ["Administrador", "Encargado de catálogo"],
  payments: ["Administrador", "Encargado de pedidos"],
  settings: ["Administrador"],
  notifications: ["Administrador"],
  promotions: ["Administrador"],
  customers: ["Administrador", "Encargado de pedidos"],
  credits: ["Administrador", "Encargado de pedidos"],
  applications: ["Administrador"],
  inventory: ["Administrador", "Encargado de catálogo", "Encargado de pedidos"],
};

export function can(user: User | null, section: Section): boolean {
  return !!user && user.roles.some((r) => ROLES[section].includes(r));
}
