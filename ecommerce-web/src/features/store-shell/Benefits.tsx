import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import PaymentsOutlined from "@mui/icons-material/PaymentsOutlined";
import StorefrontOutlined from "@mui/icons-material/StorefrontOutlined";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import type { StoreConfig } from "@/shared/config/store-config";
import { formatMoney } from "@/shared/lib/money";

/** Franja de beneficios armada SOLO con lo que esta tienda tiene activado. */
export function Benefits({ store }: { store: StoreConfig }) {
  const items: { icon: ReactNode; title: string; text: string }[] = [];
  const freeFrom = Number(store.checkout.freeShippingFrom ?? 0);
  if (store.modules.delivery) {
    items.push({
      icon: <LocalShippingOutlined />,
      title: "Envío a domicilio",
      text: freeFrom > 0 ? `Gratis desde ${formatMoney(freeFrom, store.currency)}` : "Lo llevamos a tu puerta",
    });
  }
  if (store.modules.pickup) items.push({ icon: <StorefrontOutlined />, title: "Recoge en tienda", text: "Sin costo de envío" });
  items.push({ icon: <PaymentsOutlined />, title: "Paga como prefieras", text: "Efectivo o transferencia" });

  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: `repeat(${items.length}, 1fr)` }, mt: { xs: 3, md: 4 } }}>
      {items.map((i) => (
        <Stack key={i.title} direction="row" gap={1.5} alignItems="center" sx={{ p: 2, borderRadius: 3, bgcolor: "brandTint" }}>
          <Box sx={{ display: "grid", placeItems: "center", width: 44, height: 44, borderRadius: "50%", bgcolor: "background.paper" }}>{i.icon}</Box>
          <Box>
            <Typography sx={{ fontWeight: 700 }}>{i.title}</Typography>
            <Typography variant="body2" color="text.secondary">{i.text}</Typography>
          </Box>
        </Stack>
      ))}
    </Box>
  );
}
