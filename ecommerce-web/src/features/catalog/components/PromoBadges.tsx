import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import type { PromoBadge, Variant } from "../types";

interface Props {
  promotions?: PromoBadge[];
  size?: "small" | "medium";
  /** Solo en el detalle: variante elegida y todas las variantes, para mostrar solo lo que aplica a esa. */
  variants?: Variant[];
  selectedId?: number;
}

const optionText = (v: Variant) => Object.values(v.options).join(" / ") || v.sku;

/** Etiquetas verdes con las promociones vigentes. En el detalle se filtran por la variante elegida. */
export function PromoBadges({ promotions, size = "small", variants, selectedId }: Props) {
  if (!promotions?.length) return null;
  const fs = size === "small" ? "0.72rem" : "0.85rem";
  const detail = selectedId !== undefined;
  const applies = (p: PromoBadge) => p.variant_ids === null || (detail && p.variant_ids.includes(selectedId!));
  const shown = detail ? promotions.filter(applies) : promotions;
  const hidden = detail ? promotions.filter((p) => !applies(p)) : [];
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, alignItems: "flex-start" }}>
      {shown.map((p) => (
        <Box key={p.id} sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, px: 0.75, py: 0.25, borderLeft: 3, borderColor: "success.main", bgcolor: "rgba(46,125,50,.1)", color: "success.dark", fontSize: fs, fontWeight: 700, lineHeight: 1.3, borderRadius: "0 4px 4px 0" }}>
          {p.kind === "gift" ? <CardGiftcardIcon sx={{ fontSize: "1em" }} /> : <LocalOfferIcon sx={{ fontSize: "1em" }} />}
          {p.label}
          {!detail && p.variant_ids !== null && <Box component="span" sx={{ fontWeight: 500 }}>· en algunas opciones</Box>}
        </Box>
      ))}
      {hidden.map((p) => {
        const names = (variants ?? []).filter((v) => p.variant_ids!.includes(v.id)).map(optionText);
        return (
          <Typography key={p.id} variant="caption" color="text.secondary">
            «{p.label}» aplica solo en: {names.join(", ")}
          </Typography>
        );
      })}
    </Box>
  );
}
