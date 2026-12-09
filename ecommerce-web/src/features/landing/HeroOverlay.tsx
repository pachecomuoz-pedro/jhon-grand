"use client";

import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";

/** Velo de la marca detrás del texto de la portada: asegura el contraste sobre cualquier foto o video. */
export function HeroOverlay({ hasMedia }: { hasMedia: boolean }) {
  const { palette } = useTheme();
  const bg = palette.background.default;
  const background = hasMedia
    ? `linear-gradient(100deg, ${bg} 8%, rgba(13,14,19,.78) 55%, rgba(13,14,19,.45) 100%)`
    : `radial-gradient(900px 480px at 85% 10%, rgba(212,175,55,.16), transparent 60%), linear-gradient(135deg, ${bg} 0%, #14153a 100%)`;
  return <Box aria-hidden sx={{ position: "absolute", inset: 0, zIndex: -1, background }} />;
}
