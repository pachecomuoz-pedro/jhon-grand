export type NotificationKind = "order" | "payment" | "promo" | "system" | "stock";

export interface AppNotification {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string;
  /** Ruta de la tienda («/cuenta/pedidos/P000001») o enlace https; vacío si no lleva a ningún lado. */
  link: string;
  read: boolean;
  created_at: string;
}
