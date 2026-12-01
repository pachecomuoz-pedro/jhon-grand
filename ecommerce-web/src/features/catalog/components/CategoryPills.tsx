import Box from "@mui/material/Box";
import type { Category } from "../types";
import { CategoryPill } from "./CategoryPill";

/** Lista de píldoras que llevan a cada categoría (subcategorías de una categoría). */
export function CategoryPills({ categories }: { categories: Category[] }) {
  if (!categories.length) return null;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: { xs: "stretch", sm: "center" }, gap: 2 }}>
      {categories.map((c) => <CategoryPill key={c.id} category={c} href={`/categoria/${c.slug}`} />)}
    </Box>
  );
}
