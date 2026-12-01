"use client";

import Box from "@mui/material/Box";
import Collapse from "@mui/material/Collapse";
import { useState } from "react";
import type { Category } from "../types";
import { CategoryPill } from "./CategoryPill";
import { CategoryPills } from "./CategoryPills";

/**
 * Categorías principales en píldoras. Las que tienen subcategorías se despliegan al tocarlas
 * (queda «encendida»); las demás llevan directo a su página.
 */
export function CategoryMenu({ roots, all }: { roots: Category[]; all: Category[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!roots.length) return null;
  const childrenOf = (slug: string) => all.filter((c) => c.parent === slug);
  const current = roots.find((c) => c.slug === open);
  const subs = current ? childrenOf(current.slug) : [];

  return (
    <Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: { xs: "stretch", sm: "center" }, gap: 2, p: 1 }}>
        {roots.map((c) => {
          const has = childrenOf(c.slug).length > 0;
          return has
            ? <CategoryPill key={c.id} category={c} chevron active={open === c.slug} expanded={open === c.slug} onClick={() => setOpen(open === c.slug ? null : c.slug)} />
            : <CategoryPill key={c.id} category={c} href={`/categoria/${c.slug}`} />;
        })}
      </Box>
      <Collapse in={!!current} unmountOnExit>
        {current && (
          <Box sx={{ mt: 2, p: 2.5, borderRadius: 3, border: 1, borderColor: "divider", bgcolor: "background.paper" }}>
            <CategoryPills categories={[{ ...current, name: `Ver todo en ${current.name}` }, ...subs]} />
          </Box>
        )}
      </Collapse>
    </Box>
  );
}
