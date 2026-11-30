"use client";

import CreditCardOutlined from "@mui/icons-material/CreditCardOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { CardElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ordersApi } from "@/features/orders/api";
import { OrderItemsCard } from "@/features/orders/OrderParts";
import type { OrderDetail } from "@/features/orders/types";
import { errorMessage } from "@/shared/api/errors";
import { ApiError } from "@/shared/api/http";
import type { StoreConfig } from "@/shared/config/store-config";
import { formatMoney } from "@/shared/lib/money";
import { OptionCard } from "@/shared/ui/OptionCard";
import { paymentsApi } from "./api";
import { cardTitle, expiry } from "./brand";
import { CardField, type CardFieldState } from "./CardField";
import { StripeProvider } from "./StripeProvider";
import type { SavedCard } from "./types";

function messageOf(e: unknown): string {
  return e instanceof Error && !(e instanceof ApiError) ? e.message : errorMessage(e);
}

function PaymentForm({ order, cards, currency }: { order: OrderDetail; cards: SavedCard[]; currency: string }) {
  const router = useRouter();
  const stripe = useStripe();
  const elements = useElements();
  const usable = cards.filter((c) => !c.is_expired);
  const [choice, setChoice] = useState<number | "new">(usable.find((c) => c.is_default)?.id ?? usable[0]?.id ?? "new");
  const [save, setSave] = useState(false);
  const [field, setField] = useState<CardFieldState>({ complete: false, error: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const done = () => router.replace(`/checkout/exito/${order.number}`);

  /** Pregunta a Stripe (vía el servidor) cómo quedó el pago; el servidor nunca confía en el navegador. */
  async function finish(intentId: string) {
    const payment = await paymentsApi.confirm(order.number, intentId);
    if (payment.status === "succeeded" || payment.status === "processing") return done();
    setError(payment.failure_message || "El pago no se completó. Intenta de nuevo.");
  }

  async function pay() {
    if (!stripe || !elements) return;
    setBusy(true);
    setError("");
    try {
      const saved = choice === "new" ? null : choice;
      const res = await paymentsApi.pay(order.number, { saved_card: saved, save_card: saved === null && save });

      if (saved !== null) {
        if (res.status === "succeeded" || res.status === "processing") return done();
        if (res.status === "requires_action" && res.client_secret) {
          const r = await stripe.handleCardAction(res.client_secret); // verificación 3D Secure del banco
          if (r.error) throw new Error(r.error.message ?? "No se pudo verificar la tarjeta.");
          return await finish(r.paymentIntent.id);
        }
        setError(res.failure_message || "La tarjeta fue rechazada. Intenta con otra.");
        return;
      }

      const card = elements.getElement(CardElement);
      if (!card || !res.client_secret) throw new Error("No se pudo iniciar el pago. Intenta de nuevo.");
      const r = await stripe.confirmCardPayment(res.client_secret, {
        payment_method: { card, billing_details: { name: order.customer_name, email: order.customer_email } },
      });
      if (r.error) {
        setError(r.error.message ?? "No se pudo procesar el pago.");
        return;
      }
      await finish(r.paymentIntent.id);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const canPay = !!stripe && !busy && (choice !== "new" || field.complete);

  return (
    <Box sx={{ display: "grid", gap: 3, alignItems: "start", gridTemplateColumns: { xs: "1fr", md: "1fr 400px" } }}>
      <Card sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography variant="h3" sx={{ mb: 2 }}>Pago con tarjeta</Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError("")}>{error}</Alert>}
        <Stack gap={1.5} role="radiogroup">
          {cards.map((c) => (
            <OptionCard
              key={c.id}
              selected={choice === c.id}
              disabled={c.is_expired}
              onSelect={() => setChoice(c.id)}
              icon={<CreditCardOutlined />}
              title={cardTitle(c) + (c.is_default ? " · Principal" : "")}
              description={c.is_expired ? `Vencida (${expiry(c.exp_month, c.exp_year)})` : `Vence ${expiry(c.exp_month, c.exp_year)}`}
            />
          ))}
          <OptionCard selected={choice === "new"} onSelect={() => setChoice("new")} icon={<CreditCardOutlined />} title={cards.length ? "Usar otra tarjeta" : "Tarjeta de crédito o débito"} />
        </Stack>

        {choice === "new" && (
          <Stack gap={1} sx={{ mt: 2 }}>
            <CardField onChange={setField} />
            {field.error && <Typography variant="caption" color="error">{field.error}</Typography>}
            <FormControlLabel
              control={<Checkbox checked={save} onChange={(e) => setSave(e.target.checked)} />}
              label="Guardar esta tarjeta para próximas compras"
            />
          </Stack>
        )}

        <Button variant="contained" size="large" fullWidth disabled={!canPay} onClick={pay} sx={{ mt: 3 }}>
          {busy ? "Procesando…" : `Pagar ${formatMoney(order.total, currency)}`}
        </Button>
        <Stack direction="row" gap={0.75} alignItems="center" justifyContent="center" sx={{ mt: 1.5, color: "text.secondary" }}>
          <LockOutlined fontSize="small" />
          <Typography variant="caption">Pago seguro con Stripe. Esta tienda no guarda los datos de tu tarjeta.</Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1, textAlign: "center" }}>
          Tu pedido {order.number} se reserva durante 60 minutos. Si no se paga, se cancela solo.
        </Typography>
      </Card>
      <OrderItemsCard order={order} currency={currency} />
    </Box>
  );
}

/** Pantalla de pago de un pedido con tarjeta (también sirve para reintentar un pago). */
export function PaymentView({ number, store }: { number: string; store: StoreConfig }) {
  const router = useRouter();
  const { status } = useAuth();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [cards, setCards] = useState<SavedCard[] | null>(null);
  const [error, setError] = useState("");
  const card = store.checkout.card;

  useEffect(() => {
    if (status === "anonymous") router.replace(`/ingresar?next=${encodeURIComponent(`/checkout/pago/${number}`)}`);
    if (status !== "authenticated") return;
    Promise.all([ordersApi.get(number), paymentsApi.cards().catch(() => [] as SavedCard[])])
      .then(([o, c]) => {
        if (o.payment_status === "paid") return router.replace(`/checkout/exito/${number}`);
        setOrder(o);
        setCards(c);
      })
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? "No encontramos este pedido." : errorMessage(e)));
  }, [status, number, router]);

  if (error) return <Alert severity="error" action={<Button href="/cuenta/pedidos" color="inherit">Mis pedidos</Button>}>{error}</Alert>;
  if (!card?.enabled) return <Alert severity="warning">El pago con tarjeta no está disponible en esta tienda.</Alert>;
  if (!order || !cards) return <Skeleton variant="rounded" height={380} />;
  if (order.payment_method !== "card" || order.status === "cancelled") {
    return (
      <Alert severity="info" action={<Button href={`/cuenta/pedidos/${order.number}`} color="inherit">Ver pedido</Button>}>
        Este pedido ya no admite pago con tarjeta.
      </Alert>
    );
  }
  return (
    <StripeProvider publishableKey={card.publishableKey}>
      <PaymentForm order={order} cards={cards} currency={store.currency} />
    </StripeProvider>
  );
}
