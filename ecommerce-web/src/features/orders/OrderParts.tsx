import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { GiftLine } from "@/features/cart/components/GiftLine";
import { formatAddress, mapsUrl } from "@/features/addresses/format";
import type { StoreConfig } from "@/shared/config/store-config";
import { formatDate, formatDay } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { FULFILLMENT_LABEL, ORDER_STATUS_LABEL, PAYMENT_LABEL, PAYMENT_STATUS_LABEL } from "./labels";
import type { OrderDetail } from "./types";

/** Piezas de presentación compartidas por la confirmación y el detalle del pedido. */

export function OrderItemsCard({ order, currency }: { order: OrderDetail; currency: string }) {
  return (
    <Card sx={{ p: 3 }}>
      <Typography variant="h3" sx={{ mb: 2 }}>Productos</Typography>
      <Stack divider={<Divider />} gap={1.5}>
        {order.items.map((item, i) => item.is_gift && item.gift ? (
          <GiftLine key={i} gift={{ ...item.gift, quantity: item.quantity }} promoName={order.discount_name || undefined} />
        ) : (
          <Stack key={i} direction="row" justifyContent="space-between" gap={2}>
            <Box>
              <Typography sx={{ fontWeight: 600 }}>{item.product_name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {[item.variant_label, `${item.quantity} × ${formatMoney(item.unit_price, currency)}`].filter(Boolean).join(" · ")}
              </Typography>
            </Box>
            <Typography sx={{ fontWeight: 700 }}>{item.is_gift ? "GRATIS" : formatMoney(item.line_total, currency)}</Typography>
          </Stack>
        ))}
      </Stack>
      <Divider sx={{ my: 2 }} />
      <Stack gap={0.75}>
        <Stack direction="row" justifyContent="space-between"><span>Subtotal</span><span>{formatMoney(order.subtotal, currency)}</span></Stack>
        {Number(order.price_discount_amount) > 0 && (
          <Stack direction="row" justifyContent="space-between" sx={{ color: "success.main" }}>
            <span>{order.price_discount_name}</span>
            <span>-{formatMoney(order.price_discount_amount, currency)}</span>
          </Stack>
        )}
        {Number(order.discount_amount) - Number(order.price_discount_amount) > 0 && (
          <Stack direction="row" justifyContent="space-between" sx={{ color: "success.main" }}>
            <span>{order.discount_name || "Descuento"}{order.discount_code ? ` (${order.discount_code})` : ""}</span>
            <span>-{formatMoney(Number(order.discount_amount) - Number(order.price_discount_amount), currency)}</span>
          </Stack>
        )}
        <Stack direction="row" justifyContent="space-between">
          <span>Envío</span><span>{Number(order.shipping_cost) === 0 ? "Gratis" : formatMoney(order.shipping_cost, currency)}</span>
        </Stack>
        <Stack direction="row" justifyContent="space-between" sx={{ fontWeight: 800, fontSize: "1.125rem" }}>
          <span>Total</span><span>{formatMoney(order.total, currency)}</span>
        </Stack>
      </Stack>
    </Card>
  );
}

function Info({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box>
      <Typography variant="overline" color="text.secondary">{title}</Typography>
      <Typography component="div" sx={{ fontWeight: 600 }}>{children}</Typography>
    </Box>
  );
}

export function OrderInfoCard({ order, store }: { order: OrderDetail; store: StoreConfig }) {
  const pickup = order.fulfillment === "pickup";
  return (
    <Card sx={{ p: 3 }}>
      <Stack gap={2}>
        <Info title="Entrega">
          {FULFILLMENT_LABEL[order.fulfillment]}
          <Typography variant="body2" color="text.secondary" component="div" sx={{ fontWeight: 400 }}>
            {pickup ? store.contact.address || "Te avisaremos cuando esté listo." : (
              <>
                {order.shipping_address.recipient_name && <>{order.shipping_address.recipient_name} · {order.shipping_address.phone}<br /></>}
                {formatAddress(order.shipping_address)}
                {mapsUrl(order.shipping_address) && <><br /><Link href={mapsUrl(order.shipping_address)!} target="_blank" rel="noopener noreferrer">Ver en Google Maps</Link></>}
              </>
            )}
          </Typography>
        </Info>
        <Info title="Pago">
          {PAYMENT_LABEL[order.payment_method]}
          <Typography variant="body2" color="text.secondary" component="div" sx={{ fontWeight: 400 }}>
            {PAYMENT_STATUS_LABEL[order.payment_status]}
            {order.payment_method === "cash" && order.payment_status === "pending" && order.status !== "cancelled" && (pickup ? " · pagas al recoger" : " · pagas al recibir")}
            {order.payment_method === "card" && order.payment_status === "pending" && order.status !== "cancelled" && " · falta completar el pago"}
            {order.payment_method === "credit" && !!order.credit_days && ` · ${order.credit_days} días${order.payment_status === "pending" && order.credit_due_date ? `, págalo a más tardar el ${formatDay(order.credit_due_date)}` : ""}`}
          </Typography>
        </Info>
        {order.notes && <Info title="Tus notas">{order.notes}</Info>}
      </Stack>
    </Card>
  );
}

/** Historial de estados, del más reciente al más antiguo. */
export function OrderTimeline({ order }: { order: OrderDetail }) {
  const entries = [...order.history].reverse();
  return (
    <Card sx={{ p: 3 }}>
      <Typography variant="h3" sx={{ mb: 2 }}>Seguimiento</Typography>
      <Stack gap={2}>
        {entries.map((h, i) => (
          <Stack key={i} direction="row" gap={1.5}>
            <Box sx={{ mt: 0.75, width: 10, height: 10, flex: "0 0 auto", borderRadius: "50%", bgcolor: i === 0 ? "primary.main" : "divider" }} />
            <Box>
              <Typography sx={{ fontWeight: i === 0 ? 700 : 500 }}>{ORDER_STATUS_LABEL[h.to_status] ?? h.to_status}</Typography>
              <Typography variant="body2" color="text.secondary">
                {formatDate(h.created_at)}{h.note ? ` · ${h.note}` : ""}
              </Typography>
            </Box>
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}
