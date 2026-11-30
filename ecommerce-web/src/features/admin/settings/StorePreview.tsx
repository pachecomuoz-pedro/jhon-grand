"use client";

import FacebookOutlined from "@mui/icons-material/Facebook";
import Instagram from "@mui/icons-material/Instagram";
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import SearchIcon from "@mui/icons-material/Search";
import ShoppingCartOutlined from "@mui/icons-material/ShoppingCartOutlined";
import StarIcon from "@mui/icons-material/Star";
import StorefrontOutlined from "@mui/icons-material/StorefrontOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import { ThemeProvider } from "@mui/material/styles";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { formatMoney } from "@/shared/lib/money";
import { createStoreTheme } from "@/shared/theme/createStoreTheme";
import { themeOf, previewStore, type Draft } from "./form";
import type { AdminBanner } from "./types";

const SAMPLE = [
  { name: "Playera básica", price: 299, old: 399, tag: "Nuevo" },
  { name: "Tenis urbanos", price: 1199, old: null, tag: null },
  { name: "Mochila viaje", price: 649, old: 799, tag: "Oferta" },
];

/** Mini tienda con los valores del borrador: cambia al instante mientras se edita. */
export function StorePreview({ draft, logoUrl, banners }: { draft: Draft; logoUrl: string | null; banners: AdminBanner[] }) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const theme = useMemo(() => createStoreTheme(themeOf(draft)), [draft]);
  const s = previewStore(draft, logoUrl);
  const money = (n: number) => formatMoney(n, s.currency);
  const banner = banners.filter((b) => b.is_active).sort((a, b) => a.order - b.order)[0];
  const cartTotal = 598;
  const freeLeft = Math.max(s.freeFrom - cartTotal, 0);
  const progress = s.freeFrom > 0 ? Math.min((cartTotal / s.freeFrom) * 100, 100) : 0;
  const narrow = device === "mobile";

  return (
    <Stack gap={1.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h4">Así se ve tu tienda</Typography>
        <ToggleButtonGroup size="small" exclusive value={device} onChange={(_, v) => v && setDevice(v)} aria-label="Tamaño de vista previa">
          <ToggleButton value="desktop">Escritorio</ToggleButton>
          <ToggleButton value="mobile">Celular</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      <Box sx={{ border: 1, borderColor: "divider", borderRadius: 3, overflow: "hidden", bgcolor: "action.hover", p: narrow ? 2 : 0, display: "flex", justifyContent: "center" }}>
        <ThemeProvider theme={theme}>
          <Box sx={{ width: narrow ? 360 : "100%", maxHeight: 720, overflowY: "auto", bgcolor: "background.default", color: "text.primary", fontFamily: (t) => t.typography.fontFamily, borderRadius: narrow ? 3 : 0, border: narrow ? 1 : 0, borderColor: "divider" }}>
            {/* Aviso superior */}
            {(s.slogan || (s.freeFrom > 0 && s.modules.delivery)) && (
              <Box sx={{ bgcolor: "text.primary", color: "background.default", fontSize: 12, py: 0.75, px: 2, textAlign: "center" }}>
                {s.modules.delivery && s.freeFrom > 0 ? `Envío GRATIS en compras desde ${money(s.freeFrom)}` : s.slogan}
              </Box>
            )}
            {s.modules.maintenance && <Alert severity="warning" sx={{ borderRadius: 0 }}>Modo mantenimiento activo: los clientes verán un aviso en lugar de la tienda.</Alert>}

            {/* Encabezado */}
            <Stack direction="row" alignItems="center" gap={2} sx={{ p: 2, borderBottom: 1, borderColor: "divider" }}>
              {s.logo ? <Box component="img" src={s.logo} alt="" sx={{ height: 36, maxWidth: 110, objectFit: "contain" }} /> : <StorefrontOutlined color="primary" />}
              <Typography variant="h3" noWrap sx={{ fontWeight: 800, flexShrink: 0 }}>{s.name}</Typography>
              {!narrow && (
                <Stack direction="row" alignItems="center" gap={1} sx={{ flex: 1, bgcolor: "background.subtle", borderRadius: 99, px: 2, py: 0.75, color: "text.secondary" }}>
                  <SearchIcon fontSize="small" /><Typography variant="body2">Buscar productos…</Typography>
                </Stack>
              )}
              <Box sx={{ flex: narrow ? 1 : 0 }} />
              <ShoppingCartOutlined />
            </Stack>

            <Box sx={{ p: 2 }}>
              {/* Banner */}
              <Box sx={{ position: "relative", borderRadius: 4, overflow: "hidden", aspectRatio: narrow ? "16 / 9" : "3 / 1", background: (t) => `linear-gradient(120deg, ${t.palette.primary.main}, ${t.palette.secondary.main})` }}>
                {banner && <Box component="img" src={banner.image} alt="" sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />}
                <Stack justifyContent="center" gap={0.5} sx={{ position: "absolute", inset: 0, p: 3, color: "#fff", background: banner ? "linear-gradient(90deg, rgba(0,0,0,.55), rgba(0,0,0,0) 70%)" : "none" }}>
                  <Typography variant={narrow ? "h3" : "h2"} sx={{ color: "inherit" }}>{banner?.title || s.name}</Typography>
                  {(banner?.subtitle || s.slogan) && <Typography variant="body2" sx={{ color: "inherit", opacity: 0.9 }}>{banner ? banner.subtitle : s.slogan}</Typography>}
                  {(banner ? banner.button_text : "Ver catálogo") && <Button variant="contained" color="inherit" size="small" sx={{ alignSelf: "flex-start", mt: 1, bgcolor: "#fff", color: "#111", "&:hover": { bgcolor: "#eee" } }}>{banner ? banner.button_text : "Ver catálogo"}</Button>}
                </Stack>
              </Box>

              {/* Entregas */}
              <Stack direction="row" gap={1} flexWrap="wrap" sx={{ my: 2 }}>
                {s.modules.delivery && <Chip icon={<LocalShippingOutlined />} label={s.shipping > 0 ? `Envío ${money(s.shipping)}` : "Envío a domicilio"} color="success" variant="outlined" size="small" />}
                {s.modules.pickup && <Chip icon={<StorefrontOutlined />} label="Recoge en tienda" variant="outlined" size="small" />}
                {s.freeFrom > 0 && s.modules.delivery && <Chip label="Envío GRATIS" color="promo" size="small" />}
                {s.modules.guestCheckout && <Chip label="Compra sin cuenta" variant="outlined" size="small" />}
              </Stack>

              {/* Productos */}
              <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: narrow ? "repeat(2, 1fr)" : "repeat(3, 1fr)" }}>
                {SAMPLE.slice(0, narrow ? 2 : 3).map((p) => (
                  <Card key={p.name} sx={{ overflow: "hidden" }}>
                    <Box sx={{ aspectRatio: "1 / 1", bgcolor: "background.subtle", position: "relative" }}>
                      {p.tag && <Chip label={p.tag} size="small" color={p.tag === "Oferta" ? "error" : "primary"} sx={{ position: "absolute", top: 8, left: 8 }} />}
                    </Box>
                    <Stack gap={0.5} sx={{ p: 1.5 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.name}</Typography>
                      {s.modules.reviews && <Stack direction="row" alignItems="center" gap={0.25}><StarIcon sx={{ fontSize: 14, color: "warning.main" }} /><Typography variant="caption">4.8 (23)</Typography></Stack>}
                      <Stack direction="row" gap={1} alignItems="baseline">
                        <Typography sx={{ fontWeight: 800 }}>{money(p.price)}</Typography>
                        {p.old && <Typography variant="caption" color="text.secondary" sx={{ textDecoration: "line-through" }}>{money(p.old)}</Typography>}
                      </Stack>
                      <Button variant="contained" size="small" fullWidth>Agregar</Button>
                    </Stack>
                  </Card>
                ))}
              </Box>

              {/* Carrito */}
              <Card sx={{ p: 2, mt: 2 }}>
                <Typography variant="h4" sx={{ mb: 1 }}>Tu carrito</Typography>
                {s.freeFrom > 0 && s.modules.delivery ? (
                  <Box sx={{ mb: 1.5 }}>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>{freeLeft > 0 ? `Te faltan ${money(freeLeft)} para envío gratis` : "¡Tu envío es gratis!"}</Typography>
                    <LinearProgress variant="determinate" value={progress} color="promo" />
                  </Box>
                ) : null}
                {s.modules.coupons && (
                  <Stack direction="row" gap={1} sx={{ mb: 1.5 }}>
                    <TextField size="small" placeholder="Cupón de descuento" fullWidth /><Button variant="outlined">Aplicar</Button>
                  </Stack>
                )}
                <Stack direction="row" justifyContent="space-between" sx={{ mb: 1.5 }}><Typography>Subtotal</Typography><Typography sx={{ fontWeight: 700 }}>{money(cartTotal)}</Typography></Stack>
                <Stack direction="row" gap={1}>
                  <Button variant="contained" fullWidth>Finalizar compra</Button>
                  <Button variant="outlined" color="secondary" fullWidth>Seguir</Button>
                </Stack>
              </Card>

              <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 2 }}>
                <Chip label="Entrega rápida" color="success" size="small" />
                <Chip label="Pocas piezas" color="warning" size="small" />
                <Chip label="Agotado" color="error" variant="outlined" size="small" />
              </Stack>
            </Box>

            {/* Pie */}
            <Box sx={{ bgcolor: "background.subtle", p: 2.5, borderTop: 1, borderColor: "divider" }}>
              <Typography sx={{ fontWeight: 800 }}>{s.name}</Typography>
              {s.description && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{s.description}</Typography>}
              <Stack gap={0.25} sx={{ mt: 1 }}>
                {s.contact.email && <Typography variant="caption">{s.contact.email}</Typography>}
                {s.contact.phone && <Typography variant="caption">{s.contact.phone}</Typography>}
                {s.contact.address && <Typography variant="caption">{s.contact.address}</Typography>}
              </Stack>
              <Stack direction="row" gap={1} sx={{ mt: 1 }} color="text.secondary">
                {s.social.facebook && <FacebookOutlined fontSize="small" />}
                {s.social.instagram && <Instagram fontSize="small" />}
              </Stack>
            </Box>
          </Box>
        </ThemeProvider>
      </Box>
      <Typography variant="caption" color="text.secondary">Vista previa con datos de ejemplo. Los cambios se aplican a la tienda real al guardar.</Typography>
    </Stack>
  );
}
