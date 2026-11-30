"use client";

import AddIcon from "@mui/icons-material/Add";
import CreditCardOutlined from "@mui/icons-material/CreditCardOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { CardElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { errorMessage } from "@/shared/api/errors";
import { ApiError } from "@/shared/api/http";
import type { StoreConfig } from "@/shared/config/store-config";
import { EmptyState } from "@/shared/ui/EmptyState";
import { paymentsApi } from "./api";
import { cardTitle, expiry } from "./brand";
import { CardField, type CardFieldState } from "./CardField";
import { StripeProvider } from "./StripeProvider";
import type { SavedCard } from "./types";

function AddCardDialog({ open, hasCards, onClose, onSaved }: { open: boolean; hasCards: boolean; onClose: () => void; onSaved: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const { user } = useAuth();
  const [field, setField] = useState<CardFieldState>({ complete: false, error: "" });
  const [makeDefault, setMakeDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const card = elements?.getElement(CardElement);
    if (!stripe || !card) return;
    setBusy(true);
    setError("");
    try {
      const { client_secret } = await paymentsApi.setupIntent();
      const r = await stripe.confirmCardSetup(client_secret, {
        payment_method: { card, billing_details: { name: user ? `${user.first_name} ${user.last_name}`.trim() : undefined, email: user?.email } },
      });
      if (r.error) {
        setError(r.error.message ?? "No se pudo guardar la tarjeta.");
        return;
      }
      const method = r.setupIntent.payment_method;
      const id = typeof method === "string" ? method : method?.id;
      if (!id) throw new Error("No se pudo guardar la tarjeta.");
      await paymentsApi.addCard(id, makeDefault);
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error && !(e instanceof ApiError) ? e.message : errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} fullWidth maxWidth="xs">
      <DialogTitle>Agregar tarjeta</DialogTitle>
      <DialogContent>
        <Stack gap={1.5} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <CardField onChange={setField} />
          {field.error && <Typography variant="caption" color="error">{field.error}</Typography>}
          {hasCards && <FormControlLabel control={<Checkbox checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} />} label="Usar como tarjeta principal" />}
          <Typography variant="caption" color="text.secondary">Se guarda de forma segura en Stripe; no se te cobra nada.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button variant="contained" onClick={save} disabled={busy || !stripe || !field.complete}>{busy ? "Guardando…" : "Guardar tarjeta"}</Button>
      </DialogActions>
    </Dialog>
  );
}

function Manager() {
  const [list, setList] = useState<SavedCard[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [toRemove, setToRemove] = useState<SavedCard | null>(null);

  const load = useCallback(() => {
    paymentsApi.cards().then(setList).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  async function act(action: () => Promise<unknown>) {
    setError("");
    try {
      await action();
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (list === null) return error ? <Alert severity="error">{error}</Alert> : <Skeleton variant="rounded" height={160} />;

  return (
    <Stack gap={2}>
      {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
      <Box>
        <Button startIcon={<AddIcon />} variant="contained" onClick={() => setAdding(true)}>Agregar tarjeta</Button>
      </Box>

      {!list.length ? (
        <EmptyState title="Sin tarjetas guardadas" text="Guarda una para pagar más rápido en tus próximas compras." />
      ) : (
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
          {list.map((c) => (
            <Card key={c.id} sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 1 }}>
              <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                <CreditCardOutlined color="action" />
                <Typography variant="h4">{cardTitle(c)}</Typography>
                {c.is_default && <Chip label="Principal" color="primary" size="small" />}
                {c.is_expired && <Chip label="Vencida" color="error" size="small" />}
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Vence {expiry(c.exp_month, c.exp_year)}{c.funding ? ` · ${c.funding === "credit" ? "Crédito" : c.funding === "debit" ? "Débito" : "Prepagada"}` : ""}
              </Typography>
              <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: "auto", pt: 1 }}>
                {!c.is_default && !c.is_expired && <Button size="small" color="inherit" onClick={() => act(() => paymentsApi.makeDefault(c.id))}>Hacer principal</Button>}
                <Button size="small" color="error" onClick={() => setToRemove(c)}>Eliminar</Button>
              </Stack>
            </Card>
          ))}
        </Box>
      )}

      <AddCardDialog open={adding} hasCards={list.length > 0} onClose={() => setAdding(false)} onSaved={load} />

      <Dialog open={!!toRemove} onClose={() => setToRemove(null)}>
        <DialogTitle>¿Eliminar {toRemove ? cardTitle(toRemove) : ""}?</DialogTitle>
        <DialogContent><Typography color="text.secondary">Tu historial de pagos se conserva.</Typography></DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setToRemove(null)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={() => { const c = toRemove!; setToRemove(null); act(() => paymentsApi.removeCard(c.id)); }}>Eliminar</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

/** «Mi cuenta → Tarjetas». Solo existe si la tienda tiene Stripe configurado. */
export function SavedCardsManager({ store }: { store: StoreConfig }) {
  const card = store.checkout.card;
  if (!card?.enabled) return <EmptyState title="Pagos con tarjeta no disponibles" text="Esta tienda aún no acepta tarjetas." />;
  return (
    <StripeProvider publishableKey={card.publishableKey}>
      <Manager />
    </StripeProvider>
  );
}
