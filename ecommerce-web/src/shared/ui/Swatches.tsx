"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";

/** Muestra de colores del tema activo (solo para revisar la paleta). */
export function Swatches() {
  const { palette } = useTheme();
  const items: [string, string][] = [
    ["primary", palette.primary.main],
    ["secondary", palette.secondary.main],
    ["success", palette.success.main],
    ["warning", palette.warning.main],
    ["error", palette.error.main],
    ["info", palette.info.main],
    ["promo", palette.promo.main],
    ["fondo", palette.background.default],
    ["superficie", palette.background.subtle],
    ["texto", palette.text.primary],
  ];
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))" }}>
      {items.map(([name, color]) => (
        <Box key={name}>
          <Box sx={{ height: 64, borderRadius: 2, bgcolor: color, border: 1, borderColor: "divider" }} />
          <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 600 }}>{name}</Typography>
          <Typography variant="caption" color="text.secondary">{color}</Typography>
        </Box>
      ))}
    </Box>
  );
}
