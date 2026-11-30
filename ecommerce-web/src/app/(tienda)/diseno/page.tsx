import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { getStoreConfig } from "@/shared/api/config";
import { Swatches } from "@/shared/ui/Swatches";

/** Página TEMPORAL del paso 1: muestra la paleta y los componentes base con el tema de la tienda. */
export default async function Home() {
  const store = await getStoreConfig();
  return (
    <Container maxWidth="lg" sx={{ py: 5 }}>
      <Typography variant="h1">{store.name}</Typography>
      <Typography color="text.secondary" sx={{ mb: 4 }}>
        {store.slogan || "Paleta universal de estilos"}
      </Typography>

      <Typography variant="h3" sx={{ mb: 2 }}>Colores</Typography>
      <Swatches />

      <Typography variant="h3" sx={{ mt: 5, mb: 2 }}>Componentes</Typography>
      <Stack direction="row" gap={2} flexWrap="wrap" sx={{ mb: 3 }}>
        <Button variant="contained" size="large">Agregar al carrito</Button>
        <Button variant="contained" color="secondary">Comprar ahora</Button>
        <Button variant="outlined">Ver todo</Button>
        <Button variant="text">Cancelar</Button>
      </Stack>
      <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mb: 3 }}>
        <Chip label="Entrega rápida" color="success" />
        <Chip label="Envío GRATIS" color="promo" />
        <Chip label="Pocas piezas" color="warning" />
        <Chip label="Agotado" color="error" variant="outlined" />
      </Stack>
      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
        <Card>
          <CardContent>
            <Typography variant="h4" sx={{ mb: 1 }}>Te faltan $120.00 para envío gratis</Typography>
            <LinearProgress variant="determinate" value={65} color="promo" />
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Stack gap={2}>
              <TextField label="Correo electrónico" />
              <Button variant="contained" size="large">Iniciar sesión</Button>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    </Container>
  );
}
