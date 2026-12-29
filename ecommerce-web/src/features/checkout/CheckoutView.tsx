"use client";

import AddIcon from "@mui/icons-material/Add";
import EditOutlined from "@mui/icons-material/EditOutlined";
import HomeOutlined from "@mui/icons-material/HomeOutlined";
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import PaymentsOutlined from "@mui/icons-material/PaymentsOutlined";
import AccountBalanceOutlined from "@mui/icons-material/AccountBalanceOutlined";
import CreditCardOutlined from "@mui/icons-material/CreditCardOutlined";
import EventAvailableOutlined from "@mui/icons-material/EventAvailableOutlined";
import StorefrontOutlined from "@mui/icons-material/StorefrontOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { addressesApi } from "@/features/addresses/api";
import { AddressDialog } from "@/features/addresses/AddressDialog";
import { formatAddress } from "@/features/addresses/format";
import type { Address } from "@/features/addresses/types";
import { useAuth } from "@/features/auth/AuthProvider";
import { useCart } from "@/features/cart/CartProvider";
import { GiftLine } from "@/features/cart/components/GiftLine";
import { estimateShipping } from "@/features/cart/shipping";
import { ordersApi } from "@/features/orders/api";
import type { Fulfillment, PaymentMethod } from "@/features/orders/types";
import { errorMessage, errorMessages } from "@/shared/api/errors";
import type { StoreConfig } from "@/shared/config/store-config";
import { formatMoney } from "@/shared/lib/money";
import { EmptyState } from "@/shared/ui/EmptyState";
import { OptionCard } from "@/shared/ui/OptionCard";

const NOTES_MAX = 500;

function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <Card sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack direction="row" alignItems="center" gap={1.5} sx={{ mb: 2 }}>
        <Box sx={{ width: 28, height: 28, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: "primary.main", color: "primary.contrastText", fontWeight: 800, fontSize: 14 }}>{step}</Box>
        <Typography variant="h3">{title}</Typography>
      </Stack>
      {children}
    </Card>
  );
}

export function CheckoutView({ store }: { store: StoreConfig }) {
  const router = useRouter();
  const { status, user } = useAuth();
  const creditOptions = user?.credit_options ?? [];
  const [creditDays, setCreditDays] = useState<number | null>(null);
  const { lines, subtotal, discountAmount, cart, hasIssues, buyBlock, loading, setCart, reload } = useCart();
  const { currency, modules, checkout, contact } = store;

  const [fulfillment, setFulfillment] = useState<Fulfillment>(modules.delivery ? "delivery" : "pickup");
  const [payment, setPayment] = useState<PaymentMethod>("cash");
  const [notes, setNotes] = useState("");
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressId, setAddressId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<{ open: boolean; address: Address | null }>({ open: false, address: null });
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const placed = useRef(false);

  // Solo clientes con sesión; y sin productos no hay nada que pagar.
  useEffect(() => {
    if (status === "anonymous") router.replace("/ingresar?next=%2Fcheckout");
  }, [status, router]);
  useEffect(() => {
    if (status === "authenticated" && !loading && !lines.length && !placed.current) router.replace("/carrito");
  }, [status, loading, lines.length, router]);

  // Direcciones del cliente (la principal queda elegida).
  useEffect(() => {
    if (status !== "authenticated") return;
    addressesApi
      .list()
      .then((list) => {
        setAddresses(list);
        setAddressId((cur) => cur ?? list.find((a) => a.is_default)?.id ?? list[0]?.id ?? null);
      })
      .catch(() => setAddresses([]));
  }, [status]);

  if (!modules.delivery && !modules.pickup) {
    return <EmptyState title="Compras no disponibles" text="Esta tienda aún no tiene formas de entrega activas." actionHref="/tienda" actionLabel="Ir al inicio" />;
  }
  if (status !== "authenticated" || loading || !lines.length) {
    return <Skeleton variant="rounded" height={420} />;
  }

  const delivery = fulfillment === "delivery";
  const shipping = delivery ? estimateShipping(store, subtotal) : 0;
  const total = subtotal - discountAmount + shipping;
  const minOrder = Number(checkout.minOrderAmount) || 0;
  const belowMin = subtotal < minOrder;
  const needsAddress = delivery && addressId === null;
  const canSubmit = !busy && !buyBlock && !hasIssues && !belowMin && !needsAddress;

  function saved(address: Address) {
    setAddresses((list) => {
      const rest = (list ?? []).filter((a) => a.id !== address.id).map((a) => (address.is_default ? { ...a, is_default: false } : a));
      return [address, ...rest];
    });
    setAddressId(address.id);
  }

  async function confirm() {
    setBusy(true);
    setProblems([]);
    try {
      const order = await ordersApi.checkout({ fulfillment, payment_method: payment, credit_days: payment === "credit" ? (creditDays ?? creditOptions[0] ?? null) : null, address: delivery ? addressId : null, notes: notes.trim() });
      placed.current = true;
      setCart({ items: [], item_count: 0, subtotal: "0.00", discount: null, price_discount: null, coupon_code: "", coupon_error: "", has_issues: false }); // el servidor ya vació el carrito
      // Con tarjeta el pedido queda pendiente de pago: se sigue a la pantalla de Stripe.
      router.replace(payment === "card" ? `/checkout/pago/${order.number}` : `/checkout/exito/${order.number}`);
    } catch (e) {
      setProblems(errorMessages(e, errorMessage(e)));
      reload(); // refresca avisos de stock del carrito
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Box sx={{ display: "grid", gap: 3, alignItems: "start", gridTemplateColumns: { xs: "1fr", md: "1fr 400px" } }}>
        <Stack gap={3}>
          {problems.length > 0 && (
            <Alert severity="error" action={<Button href="/carrito" color="inherit" size="small">Ver carrito</Button>}>
              <Stack component="ul" sx={{ m: 0, pl: 2 }}>{problems.map((p, i) => <li key={i}>{p}</li>)}</Stack>
            </Alert>
          )}

          <Section step={1} title="¿Cómo quieres recibirlo?">
            <Stack gap={1.5} role="radiogroup">
              {modules.delivery && (
                <OptionCard
                  selected={delivery}
                  onSelect={() => setFulfillment("delivery")}
                  icon={<LocalShippingOutlined />}
                  title="Envío a domicilio"
                  description="Lo llevamos a la dirección que elijas."
                  right={<Typography sx={{ fontWeight: 700 }}>{estimateShipping(store, subtotal) === 0 ? "Gratis" : formatMoney(estimateShipping(store, subtotal), currency)}</Typography>}
                />
              )}
              {modules.pickup && (
                <OptionCard
                  selected={!delivery}
                  onSelect={() => setFulfillment("pickup")}
                  icon={<StorefrontOutlined />}
                  title="Recoger en tienda"
                  description={contact.address || "Te avisaremos cuando esté listo."}
                  right={<Typography sx={{ fontWeight: 700 }}>Gratis</Typography>}
                />
              )}
            </Stack>
          </Section>

          {delivery && (
            <Section step={2} title="Dirección de entrega">
              {addresses === null ? (
                <Skeleton variant="rounded" height={96} />
              ) : (
                <Stack gap={1.5} role="radiogroup">
                  {addresses.map((a) => (
                    <OptionCard
                      key={a.id}
                      selected={addressId === a.id}
                      onSelect={() => setAddressId(a.id)}
                      icon={<HomeOutlined />}
                      title={a.label + (a.is_default ? " · Principal" : "")}
                      description={
                        <>
                          {a.recipient_name} · {a.phone}
                          <br />
                          {formatAddress(a)}
                        </>
                      }
                      right={
                        <IconButton size="small" aria-label="Editar dirección" component="span" onClick={(e) => { e.stopPropagation(); setDialog({ open: true, address: a }); }}>
                          <EditOutlined fontSize="small" />
                        </IconButton>
                      }
                    />
                  ))}
                  <Button startIcon={<AddIcon />} variant={addresses.length ? "outlined" : "contained"} color={addresses.length ? "inherit" : "primary"} onClick={() => setDialog({ open: true, address: null })} sx={{ alignSelf: "flex-start" }}>
                    {addresses.length ? "Agregar otra dirección" : "Agregar dirección de entrega"}
                  </Button>
                </Stack>
              )}
            </Section>
          )}

          <Section step={delivery ? 3 : 2} title="Forma de pago">
            <Stack gap={1.5} role="radiogroup">
              <OptionCard
                selected={payment === "cash"}
                onSelect={() => setPayment("cash")}
                icon={<PaymentsOutlined />}
                title="Efectivo"
                description={delivery ? "Pagas al recibir tu pedido." : "Pagas al recoger tu pedido."}
              />
              <OptionCard
                selected={payment === "transfer"}
                onSelect={() => setPayment("transfer")}
                icon={<AccountBalanceOutlined />}
                title="Transferencia"
                description="La tienda marcará tu pedido como pagado cuando reciba la transferencia."
              />
              {creditOptions.length > 0 && (
                <Box>
                  <OptionCard
                    selected={payment === "credit"}
                    onSelect={() => { setPayment("credit"); setCreditDays((d) => d ?? creditOptions[0]); }}
                    icon={<EventAvailableOutlined />}
                    title="Crédito"
                    description={creditOptions.length === 1
                      ? `Tienes ${creditOptions[0]} días de crédito. ¿Quieres usarlo? Pagas hasta ${creditOptions[0]} días después de tu compra.`
                      : "Compra hoy y paga después: elige el plazo que más te convenga."}
                  />
                  {payment === "credit" && creditOptions.length > 1 && (
                    <Stack direction="row" gap={1} sx={{ mt: 1.5, pl: 1 }} flexWrap="wrap" role="radiogroup" aria-label="Plazo de crédito">
                      {creditOptions.map((d) => (
                        <Chip key={d} label={`${d} días`} clickable color={(creditDays ?? creditOptions[0]) === d ? "primary" : "default"}
                          variant={(creditDays ?? creditOptions[0]) === d ? "filled" : "outlined"} onClick={() => setCreditDays(d)} role="radio" aria-checked={(creditDays ?? creditOptions[0]) === d} />
                      ))}
                    </Stack>
                  )}
                </Box>
              )}
              {checkout.card?.enabled && (
                <OptionCard
                  selected={payment === "card"}
                  onSelect={() => setPayment("card")}
                  icon={<CreditCardOutlined />}
                  title="Tarjeta de crédito o débito"
                  description="Pagas ahora, de forma segura, en el siguiente paso."
                />
              )}
            </Stack>
          </Section>

          <Section step={delivery ? 4 : 3} title="Notas del pedido (opcional)">
            <TextField
              fullWidth
              multiline
              minRows={3}
              placeholder="Indicaciones para la entrega, horario preferido…"
              value={notes}
              onChange={(e) => setNotes(e.target.value.slice(0, NOTES_MAX))}
              helperText={`${notes.length}/${NOTES_MAX}`}
              slotProps={{ formHelperText: { sx: { textAlign: "right" } } }}
            />
          </Section>
        </Stack>

        {/* Resumen */}
        <Card sx={{ p: 3, position: { md: "sticky" }, top: { md: 100 } }}>
          <Typography variant="h3" sx={{ mb: 2 }}>Tu pedido</Typography>
          <Stack divider={<Divider />} gap={1.5} sx={{ mb: 2 }}>
            {lines.map((l) => (
              <Stack key={l.key} direction="row" gap={1.5} alignItems="center">
                <Box sx={{ position: "relative", flex: "0 0 auto", width: 56, height: 56, borderRadius: 2, overflow: "hidden", bgcolor: "background.subtle", border: 1, borderColor: "divider" }}>
                  {l.image && <Box component="img" src={l.image} alt="" sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{l.name}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {[Object.values(l.options).join(" / "), `x${l.quantity}`].filter(Boolean).join(" · ")}
                  </Typography>
                </Box>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatMoney(l.lineTotal, currency)}</Typography>
              </Stack>
            ))}
            {cart?.discount?.gift && <GiftLine compact gift={cart.discount.gift} promoName={cart.discount.name} />}
          </Stack>
          <Stack gap={1}>
            <Stack direction="row" justifyContent="space-between"><span>Subtotal</span><span>{formatMoney(subtotal, currency)}</span></Stack>
            {cart?.price_discount && Number(cart.price_discount.amount) > 0 && (
              <Stack direction="row" justifyContent="space-between" sx={{ color: "success.main" }}>
                <span>{cart.price_discount.name}</span><span>-{formatMoney(cart.price_discount.amount, currency)}</span>
              </Stack>
            )}
            {cart?.discount && Number(cart.discount.amount) > 0 && (
              <Stack direction="row" justifyContent="space-between" sx={{ color: "success.main" }}>
                <span>{cart.discount.name}</span><span>-{formatMoney(cart.discount.amount, currency)}</span>
              </Stack>
            )}
            <Stack direction="row" justifyContent="space-between"><span>Envío</span><span>{shipping === 0 ? "Gratis" : formatMoney(shipping, currency)}</span></Stack>
            <Divider />
            <Stack direction="row" justifyContent="space-between" sx={{ fontWeight: 800, fontSize: "1.25rem" }}><span>Total</span><span>{formatMoney(total, currency)}</span></Stack>
          </Stack>
          {buyBlock && <Alert severity="warning" sx={{ mt: 2 }}>{buyBlock}</Alert>}
          {belowMin && <Alert severity="info" sx={{ mt: 2 }}>El pedido mínimo es de {formatMoney(minOrder, currency)}.</Alert>}
          {hasIssues && <Alert severity="warning" sx={{ mt: 2 }}>Hay avisos en tu carrito. <Button href="/carrito" color="inherit" size="small">Revisar</Button></Alert>}
          {needsAddress && <Alert severity="info" sx={{ mt: 2 }}>Agrega una dirección de entrega para continuar.</Alert>}
          <Button variant="contained" size="large" fullWidth disabled={!canSubmit} onClick={confirm} sx={{ mt: 2.5 }}>
            {busy ? "Confirmando…" : payment === "card" ? "Continuar al pago" : "Confirmar pedido"}
          </Button>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1, textAlign: "center" }}>
            Los precios y existencias se confirman al crear el pedido.
          </Typography>
        </Card>
      </Box>

      <AddressDialog open={dialog.open} address={dialog.address} onClose={() => setDialog({ open: false, address: null })} onSaved={saved} />
    </>
  );
}
