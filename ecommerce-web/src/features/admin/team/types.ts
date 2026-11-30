export interface TeamMember {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  is_active: boolean;
  last_login: string | null;
  role: string | null;
}

export const ROLE_INFO: { name: string; description: string }[] = [
  { name: "Administrador", description: "Todo: pedidos, catálogo, configuración y equipo." },
  { name: "Encargado de catálogo", description: "Productos, categorías, imágenes e inventario." },
  { name: "Encargado de pedidos", description: "Ver y atender pedidos; consulta el catálogo." },
];
