"use client";

import KeyboardArrowDownRounded from "@mui/icons-material/KeyboardArrowDownRounded";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import type { Category } from "../types";

interface Props {
  category: Pick<Category, "name" | "image" | "image_active">;
  /** Seleccionada: fondo oscuro, halo dorado y la segunda imagen. */
  active?: boolean;
  /** Muestra la flecha (la categoría se despliega). */
  chevron?: boolean;
  href?: string;
  onClick?: () => void;
  expanded?: boolean;
  /** Solo muestra la píldora (sin enlace ni clic), p. ej. como encabezado de la página. */
  static?: boolean;
}

/** Píldora de categoría con imagen redonda; al seleccionarla cambia de fondo y de imagen. */
export function CategoryPill({ category, active = false, chevron = false, href, onClick, expanded, static: isStatic = false }: Props) {
  const { name, image, image_active } = category;
  const hasImage = !!(image || image_active);
  return (
    <ButtonBase
      {...(href ? { component: "a" as const, href } : isStatic ? { component: "div" as const, tabIndex: -1, role: "presentation" } : {})}
      disableRipple={isStatic}
      onClick={onClick}
      aria-expanded={chevron ? !!expanded : undefined}
      aria-current={active && href ? "page" : undefined}
      sx={(t) => ({
        display: "inline-flex", alignItems: "center", gap: 1.75, minWidth: { xs: 0, sm: 235 }, width: { xs: "100%", sm: "auto" },
        p: "8px 18px 8px 8px", borderRadius: 999, border: "1.5px solid", textAlign: "left", justifyContent: "flex-start",
        borderColor: active ? "secondary.light" : alpha(t.palette.primary.main, 0.1),
        bgcolor: active ? undefined : "background.paper",
        background: active ? `linear-gradient(135deg, ${alpha(t.palette.primary.light, 1)} 0%, ${t.palette.primary.main} 55%, ${t.palette.primary.dark} 100%)` : undefined,
        color: active ? "primary.contrastText" : "text.primary",
        pointerEvents: isStatic ? "none" : undefined, fontWeight: 600, fontSize: 15, lineHeight: 1.2,
        boxShadow: active
          ? `0 0 0 2px ${t.palette.secondary.light}, 0 0 22px ${alpha(t.palette.secondary.main, 0.48)}, 0 10px 24px ${alpha(t.palette.primary.main, 0.22)}`
          : `0 6px 18px ${alpha("#0D0E13", 0.06)}, 0 1px 3px ${alpha("#0D0E13", 0.05)}`,
        transform: active ? "translateY(-1px)" : "none",
        transition: "transform .2s ease, box-shadow .25s ease, background-color .25s ease, border-color .25s ease, color .25s ease",
        "&:hover": active || isStatic ? undefined : { transform: "translateY(-2px)", borderColor: alpha(t.palette.secondary.main, 0.55), boxShadow: `0 10px 24px ${alpha(t.palette.primary.main, 0.12)}` },
        "&.Mui-focusVisible": { boxShadow: `0 0 0 3px ${alpha(t.palette.secondary.main, 0.55)}` },
      })}
    >
      <Box sx={{ position: "relative", flex: "0 0 54px", width: 54, height: 54, borderRadius: "50%", overflow: "hidden", bgcolor: hasImage ? "transparent" : active ? "primary.dark" : "brandTint", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 22, color: active ? "secondary.main" : "text.primary" }}>
        {hasImage ? (
          <>
            {(image ?? image_active) && <Box component="img" src={(image ?? image_active)!} alt="" sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: active && image_active ? 0 : 1, transition: "opacity .22s ease" }} />}
            {image_active && <Box component="img" src={image_active} alt="" sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: active ? 1 : 0, transition: "opacity .22s ease" }} />}
          </>
        ) : name.charAt(0).toUpperCase()}
      </Box>
      <Box component="span" sx={{ flex: "1 1 auto", pr: 0.5 }}>{name}</Box>
      {chevron && <KeyboardArrowDownRounded sx={{ flex: "0 0 auto", fontSize: 22, color: active ? "secondary.light" : "secondary.main", transform: active ? "rotate(180deg)" : "none", transition: "transform .25s ease, color .25s ease" }} />}
    </ButtonBase>
  );
}
