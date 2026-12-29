export interface LandingVideo {
  provider: "file" | "youtube" | "vimeo";
  src: string;
}

export interface LandingSectionBase<K extends string, D> {
  key: K;
  data: D;
}

export type IconName = "verified" | "cold" | "truck" | "shield" | "support" | "inventory" | "receipt" | "pharmacy";

export type LandingSection =
  | LandingSectionBase<"hero", {
      eyebrow: string; title: string; subtitle: string;
      primary_label: string; primary_link: string; secondary_label: string; secondary_link: string;
      image: string | null; image_srcset?: string; video: LandingVideo | null;
      stats: { value: string; label: string }[];
    }>
  | LandingSectionBase<"lines", {
      title: string; subtitle: string;
      items: { title: string; description: string; image: string | null; image_srcset?: string; link: string }[];
    }>
  | LandingSectionBase<"differentials", {
      title: string; subtitle: string; image: string | null; image_srcset?: string;
      items: { icon: IconName | ""; title: string; description: string }[];
    }>
  | LandingSectionBase<"video", { title: string; subtitle: string; video: LandingVideo | null; poster: string | null }>
  | LandingSectionBase<"how", { title: string; subtitle: string; steps: { title: string; description: string }[] }>
  | LandingSectionBase<"coverage", {
      title: string; subtitle: string; image: string | null; image_srcset?: string; zones: { name: string; detail: string }[];
    }>
  | LandingSectionBase<"contact", { title: string; subtitle: string; hours: string }>
  | LandingSectionBase<"cta", { title: string; text: string; button_label: string; button_link: string }>;

export type SectionKey = LandingSection["key"];

/** Texto y ancla del menú de la landing para cada sección que tiene enlace. */
export const NAV: Partial<Record<SectionKey, { label: string; id: string }>> = {
  lines: { label: "Catálogo", id: "catalogo" },
  differentials: { label: "Nosotros", id: "nosotros" },
  how: { label: "Cómo comprar", id: "como-comprar" },
  coverage: { label: "Cobertura", id: "cobertura" },
  contact: { label: "Contacto", id: "contacto" },
};
