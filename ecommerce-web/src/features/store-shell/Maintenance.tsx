import ConstructionOutlined from "@mui/icons-material/ConstructionOutlined";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";

export function Maintenance({ storeName }: { storeName: string }) {
  return (
    <Container maxWidth="sm" sx={{ py: 12, textAlign: "center" }}>
      <ConstructionOutlined sx={{ fontSize: 64, color: "text.secondary" }} />
      <Typography variant="h2" sx={{ mt: 2 }}>Volvemos pronto</Typography>
      <Typography color="text.secondary" sx={{ mt: 1 }}>
        {storeName} está en mantenimiento. Gracias por tu paciencia.
      </Typography>
    </Container>
  );
}
