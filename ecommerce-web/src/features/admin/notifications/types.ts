export type Audience = "all" | "buyers" | "users";

export interface Campaign {
  id: number;
  title: string;
  body: string;
  link: string;
  audience: Audience;
  audience_label: string;
  promotional: boolean;
  recipients_count: number;
  created_by_name: string;
  created_at: string;
}

export interface CustomerOption {
  id: number;
  name: string;
  email: string;
}

export interface CampaignInput {
  title: string;
  body: string;
  link: string;
  audience: Audience;
  promotional: boolean;
  user_ids: number[];
}

export const AUDIENCES: { value: Audience; label: string; hint: string }[] = [
  { value: "all", label: "Todos los clientes", hint: "Cualquier cliente con cuenta." },
  { value: "buyers", label: "Clientes que ya han comprado", hint: "Quienes tienen al menos un pedido que no se canceló." },
  { value: "users", label: "Elegir clientes", hint: "Tú escoges a quién se lo mandas." },
];
