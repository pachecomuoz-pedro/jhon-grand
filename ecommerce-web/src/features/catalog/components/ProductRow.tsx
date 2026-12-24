import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ProductListItem } from "../types";
import { ProductCard } from "./ProductCard";

/** Fila horizontal de productos con título y «Ver todo» (como en las capturas de referencia). */
export function ProductRow({ title, href, products, currency }: { title: string; href: string; products: ProductListItem[]; currency: string }) {
  if (!products.length) return null;
  return (
    <Box component="section" sx={{ mt: { xs: 4, md: 6 } }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Typography variant="h2">{title}</Typography>
        <Button href={href} color="inherit" sx={{ fontWeight: 700, textDecoration: "underline" }}>Ver todo</Button>
      </Stack>
      <Box sx={{ display: "flex", gap: 2, overflowX: "auto", scrollSnapType: "x proximity", pb: 1.5, mx: { xs: -2, md: 0 }, px: { xs: 2, md: 0 } }}>
        {products.map((p) => (
          <Box key={`${p.id}-${p.variant_id ?? 0}`} sx={{ flex: "0 0 auto", width: { xs: 160, sm: 200, md: 220 }, scrollSnapAlign: "start" }}>
            <ProductCard product={p} currency={currency} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
