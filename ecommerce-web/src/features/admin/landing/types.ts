export type FieldType = "text" | "textarea" | "link" | "select" | "image" | "video" | "list";

export interface SchemaField {
  name: string;
  label: string;
  type: FieldType;
  max_length?: number;
  help?: string;
  options?: { value: string; label: string }[];
  fields?: SchemaField[];
  max_items?: number;
  item_label?: string;
}

export interface SchemaSection {
  key: string;
  title: string;
  nav_label: string | null;
  help: string;
  fields: SchemaField[];
}

/** Imagen o video guardado: `asset` si es un archivo subido; solo `url` si es un enlace de YouTube/Vimeo. */
export interface MediaValue {
  asset?: number;
  url?: string;
}

export type Data = Record<string, unknown>;

export interface AdminSection {
  key: string;
  title: string;
  enabled: boolean;
  order: number;
  customized: boolean;
  data: Data;
}

export interface UploadedAsset {
  id: number;
  kind: "image" | "video";
  url: string;
  name: string;
}
