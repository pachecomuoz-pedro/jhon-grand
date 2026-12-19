import Box from "@mui/material/Box";
import type { ProductListItem } from "../types";
import { ProductCard } from "./ProductCard";

export function ProductGrid({ products, currency }: { products: ProductListItem[]; currency: string }) {
  return (
    <Box sx={{ display: "grid", gap: { xs: 1.5, md: 2.5 }, gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(3, 1fr)", lg: "repeat(4, 1fr)" } }}>
      {products.map((p) => (
        <ProductCard key={`${p.id}-${p.variant_id ?? 0}`} product={p} currency={currency} />
      ))}
    </Box>
  );
}
