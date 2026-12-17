export interface AddressFields {
  label: string;
  recipient_name: string;
  phone: string;
  street: string;
  exterior_number: string;
  interior_number: string;
  neighborhood: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  references: string;
}

export interface Address extends AddressFields {
  id: number;
  latitude: string | null;
  longitude: string | null;
  is_default: boolean;
}

export type AddressInput = AddressFields & { is_default?: boolean; latitude?: string | null; longitude?: string | null };

/** Respuesta de «usar enlace de Google Maps». `address` es una propuesta (puede venir vacía o incompleta). */
export interface MapsLocation {
  latitude: string;
  longitude: string;
  place_text: string;
  maps_url: string;
  address: Partial<Pick<AddressFields, "street" | "exterior_number" | "neighborhood" | "postal_code" | "city" | "state">> | null;
}
