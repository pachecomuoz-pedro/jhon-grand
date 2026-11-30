import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { StoreConfig } from "@/shared/config/store-config";
import { formatMoney } from "@/shared/lib/money";
import { estimateShipping } from "../shipping";
import type { CartDiscount } from "../types";
import { CouponBox } from "./CouponBox";

interface Props {
  store: StoreConfig;
  subtotal: number;
  discount: CartDiscount | null;
  priceDiscount: { name: string; amount: string } | null;
  discountAmount: number;
  itemCount: number;
  authenticated: boolean;
  blocked: boolean; // hay avisos de stock
  onClear: () => void;
}

function Row({ label, value, strong, good }: { label: string; value: string; strong?: boolean; good?: boolean }) {
  return (
    <Stack direction="row" justifyContent="space-between" sx={{ fontWeight: strong ? 800 : 400, fontSize: strong ? "1.125rem" : "1rem", color: good ? "success.main" : undefined }}>
      <span>{label}</span>
      <span>{value}</span>
    </Stack>
  );
}

export function OrderSummary({ store, subtotal, discount, priceDiscount, discountAmount, itemCount, authenticated, blocked, onClear }: Props) {
  const { currency, modules, checkout } = store;
  const shipping = estimateShipping(store, subtotal);
  const minOrder = Number(checkout.minOrderAmount) || 0;
  const belowMin = subtotal < minOrder;
  const disabled = blocked || belowMin;
  const checkoutHref = authenticated ? "/checkout" : "/ingresar?next=%2Fcheckout";

  return (
    <Card sx={{ p: 3, position: { md: "sticky" }, top: { md: 100 } }}>
      <Typography variant="h3" sx={{ mb: 2 }}>Resumen de compra</Typography>
      {modules.coupons && authenticated && (
        <>
          <CouponBox />
          <Divider sx={{ my: 2 }} />
        </>
      )}
      {modules.coupons && !authenticated && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Inicia sesión para usar cupones y ver tus promociones.
        </Typography>
      )}
      <Stack gap={1.25}>
        <Row label={`Productos (${itemCount})`} value={formatMoney(subtotal, currency)} />
        {priceDiscount && Number(priceDiscount.amount) > 0 && <Row good label={priceDiscount.name} value={`-${formatMoney(priceDiscount.amount, currency)}`} />}
        {discount && Number(discount.amount) > 0 && <Row good label={discount.name} value={`-${formatMoney(discount.amount, currency)}`} />}
        {modules.delivery ? (
          <Row label="Envío" value={shipping === 0 ? "Gratis" : formatMoney(shipping, currency)} />
        ) : (
          <Row label="Entrega" value="Recoger en tienda" />
        )}
        <Divider />
        <Row label="Total estimado" value={formatMoney(subtotal - discountAmount + shipping, currency)} strong />
      </Stack>
      {modules.delivery && modules.pickup && shipping > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Si eliges recoger en tienda no pagas envío.
        </Typography>
      )}
      {belowMin && (
        <Alert severity="info" sx={{ mt: 2 }}>
          El pedido mínimo es de {formatMoney(minOrder, currency)}. Te faltan {formatMoney(minOrder - subtotal, currency)}.
        </Alert>
      )}
      {blocked && <Alert severity="warning" sx={{ mt: 2 }}>Resuelve los avisos de tus productos para continuar.</Alert>}
      <Button href={checkoutHref} variant="contained" size="large" fullWidth disabled={disabled} sx={{ mt: 2.5 }}>
        {authenticated ? "Continuar con la compra" : "Inicia sesión para comprar"}
      </Button>
      {!authenticated && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1, textAlign: "center" }}>
          Tu carrito se conserva al iniciar sesión.
        </Typography>
      )}
      <Button href="/productos" color="inherit" fullWidth sx={{ mt: 1 }}>Seguir comprando</Button>
      <Button color="inherit" fullWidth onClick={onClear} sx={{ mt: 0.5, color: "text.secondary" }}>Vaciar carrito</Button>
    </Card>
  );
}
