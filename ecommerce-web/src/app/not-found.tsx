import SearchIcon from "@mui/icons-material/Search";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Metadata } from "next";
import { StoreFrame } from "@/features/store-shell/StoreFrame";
import { NOINDEX } from "@/shared/seo/site";

export const metadata: Metadata = { title: "Página no encontrada", robots: NOINDEX };

/** 404 general (rutas que no existen). Conserva el código 404 y ofrece buscador y salidas útiles. */
export default function NotFound() {
  return (
    <StoreFrame blockOnMaintenance={false}>
      <Stack alignItems="center" gap={2} sx={{ py: { xs: 8, md: 12 }, px: 2, textAlign: "center" }}>
        <Typography variant="h1" component="h1">No encontramos esta página</Typography>
        <Typography color="text.secondary" sx={{ maxWidth: 520 }}>
          Puede que la dirección esté mal escrita o que el producto o la categoría ya no esté disponible. Prueba buscando lo que necesitas.
        </Typography>
        <Box component="form" action="/buscar" method="get" role="search" sx={{ width: "100%", maxWidth: 460, mt: 1 }}>
          <TextField
            name="q" type="search" fullWidth placeholder="Buscar productos" aria-label="Buscar productos"
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }}
          />
        </Box>
        <Stack direction="row" gap={1.5} flexWrap="wrap" justifyContent="center" sx={{ mt: 1 }}>
          <Button href="/" variant="outlined" color="inherit">Ir al inicio</Button>
          <Button href="/tienda" variant="contained">Ir a la tienda</Button>
        </Stack>
      </Stack>
    </StoreFrame>
  );
}
