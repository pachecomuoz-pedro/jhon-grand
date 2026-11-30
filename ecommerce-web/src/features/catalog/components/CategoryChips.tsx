import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import type { Category } from "../types";

/** Categorías en círculos con imagen (o inicial si no tiene). */
export function CategoryChips({ categories }: { categories: Category[] }) {
  if (!categories.length) return null;
  return (
    <Box sx={{ display: "flex", gap: { xs: 2, md: 3 }, overflowX: "auto", py: 1, scrollbarWidth: "none" }}>
      {categories.map((c) => (
        <ButtonBase key={c.id} href={`/categoria/${c.slug}`} sx={{ flexDirection: "column", gap: 1, width: 88, flex: "0 0 auto", borderRadius: 2 }}>
          <Avatar src={c.image ?? undefined} alt="" sx={{ width: 72, height: 72, bgcolor: "brandTint", color: "text.primary", fontWeight: 800, fontSize: 28, border: 1, borderColor: "divider" }}>
            {c.name.charAt(0).toUpperCase()}
          </Avatar>
          <Typography variant="caption" sx={{ fontWeight: 600, textAlign: "center", lineHeight: 1.2 }}>{c.name}</Typography>
        </ButtonBase>
      ))}
    </Box>
  );
}
