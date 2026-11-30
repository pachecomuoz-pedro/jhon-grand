import CardGiftcardOutlined from "@mui/icons-material/CardGiftcardOutlined";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { GiftInfo } from "../types";

/**
 * Producto de regalo: se distingue de los demás por la franja verde a la izquierda,
 * la etiqueta GRATIS (sin precio) y el icono de regalo. `compact` es para el resumen del checkout.
 */
export function GiftLine({ gift, promoName, compact = false }: { gift: GiftInfo; promoName?: string; compact?: boolean }) {
  const size = compact ? 56 : { xs: 80, sm: 104 };
  return (
    <Box
      sx={{
        borderLeft: 4,
        borderColor: "success.main",
        bgcolor: (t) => `${t.palette.success.main}0F`,
        borderRadius: 1,
        pl: compact ? 1.25 : 2,
        pr: compact ? 1 : 2,
        py: compact ? 1 : 2,
      }}
    >
      <Stack direction="row" gap={compact ? 1.5 : 2} alignItems={compact ? "center" : "flex-start"}>
        <Box sx={{ flex: "0 0 auto", width: size, height: size, borderRadius: compact ? 2 : 3, overflow: "hidden", bgcolor: "background.subtle", border: 1, borderColor: "divider" }}>
          {gift.image && <Box component="img" src={gift.image} alt={gift.name} sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
        </Box>
        <Stack sx={{ flex: 1, minWidth: 0 }} gap={0.25}>
          <Stack direction="row" alignItems="center" gap={0.75} sx={{ color: "success.main" }}>
            <CardGiftcardOutlined sx={{ fontSize: 16 }} />
            <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 }} noWrap>
              {promoName ? `Regalo · ${promoName}` : "Regalo"}
            </Typography>
          </Stack>
          <Typography variant={compact ? "body2" : "body1"} noWrap={compact} sx={{ fontWeight: 700 }}>{gift.name}</Typography>
          {gift.variant && <Typography variant={compact ? "caption" : "body2"} color="text.secondary">{gift.variant}</Typography>}
          {!compact && gift.description && (
            <Typography variant="body2" color="text.secondary" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
              {gift.description}
            </Typography>
          )}
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: compact ? 0 : 0.5 }}>
            <Typography variant="caption" color="text.secondary">Cantidad: {gift.quantity}</Typography>
            <Chip label="GRATIS" color="success" size="small" sx={{ fontWeight: 800, letterSpacing: 0.5 }} />
          </Stack>
        </Stack>
      </Stack>
    </Box>
  );
}
