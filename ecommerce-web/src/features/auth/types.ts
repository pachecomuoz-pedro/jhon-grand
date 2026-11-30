export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  roles: string[];
  /** null para el personal (no tiene perfil de cliente). */
  accepts_marketing?: boolean | null;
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
