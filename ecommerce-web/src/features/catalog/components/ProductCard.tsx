import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import AcUnitRounded from "@mui/icons-material/AcUnitRounded";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { Price } from "@/shared/ui/Price";
import type { ProductListItem } from "../types";

export function ProductCard({ product, currency }: { product: ProductListItem; currency: string }) {
  return (
    <Card sx={{ height: "100%", transition: "box-shadow .2s", "&:hover": { boxShadow: 3 } }}>
      <CardActionArea href={product.variant_id ? `/producto/${product.slug}?variante=${product.variant_id}` : `/producto/${product.slug}`} sx={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start" }}>
        <Box sx={{ position: "relative", aspectRatio: "1 / 1", bgcolor: "background.subtle" }}>
          {product.image ? (
            <Box component="img" src={product.image} alt={product.name} loading="lazy" sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block", opacity: product.in_stock ? 1 : 0.5 }} />
          ) : (
            <Box sx={{ height: "100%", display: "grid", placeItems: "center", color: "text.disabled", fontWeight: 700 }}>Sin imagen</Box>
          )}
          {product.cold_chain && <Chip icon={<AcUnitRounded />} label="Red fría" size="small" color="info" sx={{ position: "absolute", top: 8, right: 8, fontWeight: 700 }} />}
          {!!product.promotions?.length && (
            <Chip
              icon={product.promotions[0].kind === "gift" ? <CardGiftcardIcon /> : <LocalOfferIcon />}
              label={product.promotions.length > 1 ? `${product.promotions[0].label} +${product.promotions.length - 1}` : product.promotions[0].label}
              size="small" color="error"
              sx={{ position: "absolute", top: 8, left: 8, maxWidth: product.cold_chain ? "calc(100% - 120px)" : "calc(100% - 16px)", fontWeight: 800, "& .MuiChip-label": { overflow: "hidden", textOverflow: "ellipsis" } }}
            />
          )}
          {!product.in_stock && <Chip label="Agotado" size="small" sx={{ position: "absolute", bottom: 8, left: 8, bgcolor: "background.paper" }} />}
        </Box>
        <Box sx={{ p: 1.5, display: "flex", flexDirection: "column", gap: 0.5, flex: 1 }}>
          {product.brand && <Typography variant="caption" color="text.secondary">{product.brand}</Typography>}
          <Typography variant="body2" sx={{ fontWeight: 600, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: "2.6em" }}>
            {product.name}{product.variant_label ? ` ${product.variant_label}` : ""}
          </Typography>
          <Box sx={{ mt: "auto", pt: 0.5 }}>
            <Price min={product.min_price} max={product.max_price} promo={product.promo_min_price} currency={currency} />
          </Box>
        </Box>
      </CardActionArea>
    </Card>
  );
}
