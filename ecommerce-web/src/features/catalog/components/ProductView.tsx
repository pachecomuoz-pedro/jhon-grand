"use client";

import AddShoppingCartOutlined from "@mui/icons-material/AddShoppingCartOutlined";
import { PromoBadges } from "./PromoBadges";
import Add from "@mui/icons-material/Add";
import Remove from "@mui/icons-material/Remove";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Snackbar from "@mui/material/Snackbar";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { useCart } from "@/features/cart/CartProvider";
import { errorMessage } from "@/shared/api/errors";
import { Price } from "@/shared/ui/Price";
import { formatMoney } from "@/shared/lib/money";
import AcUnitRounded from "@mui/icons-material/AcUnitRounded";
import type { ProductDetail, Variant } from "../types";

const MAX_QTY = 99;

/** Datos de la ficha técnica (laboratorio, código, IVA…) que van antes de las especificaciones libres. */
function dataRows(p: ProductDetail, v: Variant | undefined, currency: string): [string, string][] {
  const rows: [string, string | null][] = [
    ["Laboratorio", p.laboratory || null],
    ["Sustancia activa", p.active_substance || null],
    ["Código de barras", v?.barcode || null],
    ["Tasa de IVA", v?.vat_rate != null ? `${Number(v.vat_rate)} %` : null],
    ["Precio máximo al público", v?.max_public_price != null ? formatMoney(v.max_public_price, currency) : null],
    ["Cantidad por corrugado", v?.units_per_case != null ? `${v.units_per_case} piezas` : null],
  ];
  return rows.filter((r): r is [string, string] => r[1] !== null);
}

function specRows(specs: ProductDetail["specs"]): [string, string][] {
  if (!specs || Array.isArray(specs) || typeof specs !== "object") return [];
  return Object.entries(specs).map(([k, v]) => [k, String(v)]);
}

export function ProductView({ product, currency, initialVariantId }: { product: ProductDetail; currency: string; initialVariantId?: number }) {
  const { add } = useCart();
  const names = product.option_names;
  const variants = product.variants;

  const initial = variants.find((v) => v.id === initialVariantId) ?? variants.find((v) => v.in_stock) ?? variants[0];
  const [selected, setSelected] = useState<Record<string, string>>(initial?.options ?? {});
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const variant: Variant | undefined = useMemo(
    () => variants.find((v) => names.every((n) => v.options[n] === selected[n])) ?? (names.length ? undefined : variants[0]),
    [variants, names, selected],
  );

  const values = (name: string) => [...new Set(variants.map((v) => v.options[name]).filter(Boolean))];

  /** Al elegir un valor se busca la mejor variante: respeta las otras elecciones, prefiere la que hay en existencia. */
  function choose(name: string, value: string) {
    const withValue = variants.filter((v) => v.options[name] === value);
    const matchesOthers = (v: Variant) => names.every((n) => n === name || v.options[n] === selected[n]);
    const best = withValue.find((v) => matchesOthers(v) && v.in_stock) ?? withValue.find(matchesOthers) ?? withValue.find((v) => v.in_stock) ?? withValue[0];
    if (best) setSelected({ ...best.options });
    setActiveImage(null);
  }

  const available = (name: string, value: string) =>
    variants.some((v) => v.options[name] === value && v.in_stock && names.every((n) => n === name || v.options[n] === selected[n]));

  const images = useMemo(() => {
    const own = product.images.filter((i) => variant && i.variant === variant.id);
    const general = product.images.filter((i) => i.variant === null);
    return own.length ? [...own, ...general] : general.length ? general : product.images;
  }, [product.images, variant]);
  const current = images.find((i) => i.id === activeImage) ?? images[0];

  const price = variant ?? undefined;
  const shown = price?.promo_price && Number(price.promo_price) < Number(price.price) ? price.promo_price : price?.price;
  const was = price?.promo_price ? price.price : price?.compare_at_price;
  const discount = shown && was && Number(was) > Number(shown)
    ? Math.round((1 - Number(shown) / Number(was)) * 100)
    : 0;
  const canBuy = !!variant && variant.in_stock;

  async function addToCart() {
    if (!variant) return;
    setBusy(true);
    try {
      await add(variant.id, quantity, {
        name: product.name,
        slug: product.slug,
        image: current?.image ?? product.image,
        price: variant.price,
        options: variant.options,
      });
      setToast({ type: "success", text: "Agregado al carrito" });
    } catch (e) {
      setToast({ type: "error", text: errorMessage(e, "No se pudo agregar al carrito.") });
    } finally {
      setBusy(false);
    }
  }

  const specs = [...dataRows(product, variant, currency), ...specRows(product.specs)];

  return (
    <>
      <Box sx={{ display: "grid", gap: { xs: 3, md: 6 }, gridTemplateColumns: { xs: "1fr", md: "1.1fr 1fr" } }}>
        {/* Galería */}
        <Stack gap={1.5}>
          <Box sx={{ aspectRatio: "1 / 1", borderRadius: 4, overflow: "hidden", bgcolor: "background.subtle", border: 1, borderColor: "divider" }}>
            {current ? (
              <Box component="img" src={current.image} alt={current.alt_text || product.name} sx={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
            ) : (
              <Box sx={{ height: "100%", display: "grid", placeItems: "center", color: "text.disabled", fontWeight: 700 }}>Sin imagen</Box>
            )}
          </Box>
          {images.length > 1 && (
            <Stack direction="row" gap={1} sx={{ overflowX: "auto" }}>
              {images.map((img) => (
                <Box
                  key={img.id}
                  component="button"
                  onClick={() => setActiveImage(img.id)}
                  aria-label="Ver imagen"
                  sx={{ flex: "0 0 auto", width: 72, height: 72, p: 0, borderRadius: 2, overflow: "hidden", cursor: "pointer", bgcolor: "background.subtle", border: 2, borderColor: img.id === current?.id ? "primary.main" : "divider" }}
                >
                  <Box component="img" src={img.image} alt="" sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                </Box>
              ))}
            </Stack>
          )}
        </Stack>

        {/* Compra */}
        <Stack gap={2.5}>
          <Box>
            {product.brand && <Typography variant="body2" color="text.secondary">{product.brand}</Typography>}
            <Typography variant="h1" sx={{ fontSize: { xs: "1.75rem", md: "2.25rem" } }}>{product.name}</Typography>
            {product.active_substance && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Sustancia activa: <Link href={`/buscar?q=${encodeURIComponent(product.active_substance)}`} color="inherit" sx={{ fontWeight: 600 }}>{product.active_substance}</Link>
              </Typography>
            )}
          </Box>

          {product.cold_chain && (
            <Stack direction="row" alignItems="center" gap={2} role="note" sx={{ p: 2, borderRadius: 2, bgcolor: "info.main", color: "info.contrastText" }}>
              <AcUnitRounded sx={{ fontSize: 44 }} />
              <Box>
                <Typography sx={{ fontWeight: 800, fontSize: { xs: "1.4rem", md: "1.75rem" }, lineHeight: 1.1, letterSpacing: "0.04em" }}>RED FRÍA</Typography>
                <Typography variant="body2">Producto refrigerado: requiere cadena de frío (2 a 8 °C) en su almacenamiento y entrega.</Typography>
              </Box>
            </Stack>
          )}

          {price ? (
            <Stack direction="row" gap={1.5} alignItems="center" flexWrap="wrap">
              <Price min={price.price} compareAt={price.compare_at_price} promo={price.promo_price} currency={currency} size="lg" />
              {discount > 0 && <Chip label={`-${discount}%`} color="promo" size="small" />}
            </Stack>
          ) : (
            <Typography color="text.secondary">Esta combinación no está disponible.</Typography>
          )}

          <PromoBadges promotions={product.promotions} size="medium" variants={variants} selectedId={variant?.id ?? -1} />

          {names.map((name) => (
            <Box key={name}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                {name}: <Box component="span" sx={{ fontWeight: 400 }}>{selected[name]}</Box>
              </Typography>
              <Stack direction="row" gap={1} flexWrap="wrap">
                {values(name).map((value) => {
                  const active = selected[name] === value;
                  const ok = available(name, value);
                  return (
                    <Chip
                      key={value}
                      label={value}
                      onClick={() => choose(name, value)}
                      color={active ? "primary" : "default"}
                      variant={active ? "filled" : "outlined"}
                      sx={{ borderRadius: 2, height: 40, px: 0.5, opacity: ok || active ? 1 : 0.45, textDecoration: ok ? "none" : "line-through" }}
                    />
                  );
                })}
              </Stack>
            </Box>
          ))}

          <Stack direction="row" gap={1} alignItems="center">
            <Chip label={canBuy ? "Disponible" : "Agotado"} color={canBuy ? "success" : "error"} variant="outlined" size="small" />
          </Stack>

          <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
            <Stack direction="row" alignItems="center" sx={{ border: 1, borderColor: "divider", borderRadius: 3, alignSelf: { xs: "stretch", sm: "auto" }, justifyContent: "space-between" }}>
              <IconButton onClick={() => setQuantity((q) => Math.max(1, q - 1))} disabled={quantity <= 1} aria-label="Menos"><Remove /></IconButton>
              <Typography sx={{ minWidth: 36, textAlign: "center", fontWeight: 700 }}>{quantity}</Typography>
              <IconButton onClick={() => setQuantity((q) => Math.min(MAX_QTY, q + 1))} aria-label="Más"><Add /></IconButton>
            </Stack>
            <Button variant="contained" size="large" startIcon={<AddShoppingCartOutlined />} disabled={!canBuy || busy} onClick={addToCart} sx={{ flex: 1 }}>
              {canBuy ? "Agregar al carrito" : "Agotado"}
            </Button>
          </Stack>

          {variant?.description && (
            <Box>
              <Typography variant="h4" sx={{ mb: 1 }}>Descripción</Typography>
              <Typography color="text.secondary" sx={{ whiteSpace: "pre-line" }}>{variant.description}</Typography>
            </Box>
          )}

          {specs.length > 0 && (
            <Box>
              <Typography variant="h4" sx={{ mb: 1 }}>Características</Typography>
              <Table size="small">
                <TableBody>
                  {specs.map(([k, v]) => (
                    <TableRow key={k}>
                      <TableCell sx={{ fontWeight: 600, width: "40%", bgcolor: "background.subtle" }}>{k}</TableCell>
                      <TableCell>{v}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </Stack>
      </Box>

      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {toast ? (
          <Alert
            severity={toast.type}
            variant="filled"
            onClose={() => setToast(null)}
            action={toast.type === "success" ? <Button href="/carrito" color="inherit" size="small">Ver carrito</Button> : undefined}
          >
            {toast.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}
