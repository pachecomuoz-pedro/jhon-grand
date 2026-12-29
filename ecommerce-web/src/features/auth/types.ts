export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  roles: string[];
  /** null para el personal (no tiene perfil de cliente). */
  accepts_marketing?: boolean | null;
  /** Plazos de crédito (días) que el cliente puede usar al pagar; vacío si no tiene crédito. */
  credit_options?: number[];
  /** Alta B2B (solo clientes). `can_buy` = aprobado y con el correo confirmado. */
  account?: AccountState | null;
}

export interface AccountState {
  status: "pending" | "approved" | "rejected";
  rejection_reason: string;
  email_verified: boolean;
  can_buy: boolean;
  has_documents: boolean;
}

/** Por qué una cuenta todavía no puede comprar ("" si puede). */
export function buyBlockReason(user: User | null): string {
  const a = user?.account;
  if (!a || a.can_buy) return "";
  if (a.status === "pending") return "Tu cuenta está en revisión. Podrás comprar en cuanto la aprobemos.";
  if (a.status === "rejected") return "Tu solicitud necesita correcciones antes de poder comprar.";
  return "Confirma tu correo con el enlace que te enviamos para poder comprar.";
}

export interface RegisterData {
  email: string;
  password: string;
  first_name: string;
  last_name?: string;
  phone?: string;
  accepts_marketing?: boolean;
}

/** Roles que entran al panel (deben coincidir con STAFF_ROLES del backend). */
export const STAFF_ROLES = ["Administrador", "Encargado de catálogo", "Encargado de pedidos"];
export const isStaff = (user: User | null) => !!user && user.roles.some((r) => STAFF_ROLES.includes(r));
