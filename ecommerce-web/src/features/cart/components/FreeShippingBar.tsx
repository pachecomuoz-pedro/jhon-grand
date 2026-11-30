import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { StoreConfig } from "@/shared/config/store-config";
import { formatMoney } from "@/shared/lib/money";

export function FreeShippingBar({ store, subtotal }: { store: StoreConfig; subtotal: number }) {
  const threshold = Number(store.checkout.freeShippingFrom ?? 0);
  if (!store.modules.delivery || threshold <= 0) return null;
  const remaining = Math.max(0, threshold - subtotal);
  const reached = remaining === 0;
  return (
    <Box sx={{ p: 2, borderRadius: 3, bgcolor: reached ? "success.main" : "brandTint", color: reached ? "success.contrastText" : "text.primary" }}>
      <Stack direction="row" gap={1} alignItems="center" sx={{ mb: reached ? 0 : 1 }}>
        <LocalShippingOutlined />
        <Typography sx={{ fontWeight: 700 }}>
          {reached ? "¡Tienes envío GRATIS!" : `Te faltan ${formatMoney(remaining, store.currency)} para envío gratis`}
        </Typography>
      </Stack>
      {!reached && <LinearProgress variant="determinate" value={Math.min(100, (subtotal / threshold) * 100)} color="promo" />}
    </Box>
  );
}
