import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { EmptyState } from "@/shared/ui/EmptyState";
import { getProducts, getVariantCards } from "../server";
import { PAGE_SIZE, type ProductQuery } from "../types";
import { ListingPagination } from "./ListingPagination";
import { ListingToolbar } from "./ListingToolbar";
import { ProductGrid } from "./ProductGrid";

const visuallyHidden = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;

/** Listado reutilizable (todos, por categoría, búsqueda): lo único que cambia es el título y el filtro fijo. */
export async function ProductListing({ title, subtitle, query, currency, above, heading, byVariant }: { byVariant?: boolean; title: string; subtitle?: string; query: ProductQuery; currency: string; above?: ReactNode; heading?: ReactNode }) {
  const data = await (byVariant ? getVariantCards(query) : getProducts(query));
  const page = Math.max(1, Number(query.page) || 1);
  return (
    <Container maxWidth={false} sx={{ maxWidth: "1280px !important", py: { xs: 3, md: 5 } }}>
      {heading ? (
        <>
          {/* El título real sigue en el HTML (buscadores y lectores de pantalla); lo que se ve es la píldora. */}
          <Typography variant="h1" sx={visuallyHidden}>{title}</Typography>
          <Box aria-hidden>{heading}</Box>
        </>
      ) : (
        <Typography variant="h1" sx={{ fontSize: { xs: "1.75rem", md: "2.25rem" } }}>{title}</Typography>
      )}
      {subtitle && <Typography color="text.secondary" sx={{ mt: 0.5 }}>{subtitle}</Typography>}
      {above && <Box sx={{ mt: 2 }}>{above}</Box>}
      <Box sx={{ mt: 3 }}>
        <ListingToolbar total={data.count} />
        {data.results.length ? (
          <>
            <ProductGrid products={data.results} currency={currency} />
            <ListingPagination pages={Math.ceil(data.count / PAGE_SIZE)} page={page} />
          </>
        ) : (
          <EmptyState title="No encontramos productos" text="Prueba con otra búsqueda o quita los filtros." actionHref="/productos" actionLabel="Ver todos los productos" />
        )}
      </Box>
    </Container>
  );
}
