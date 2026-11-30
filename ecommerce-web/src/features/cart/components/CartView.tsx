"use client";

import ShoppingCartOutlined from "@mui/icons-material/ShoppingCartOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import Skeleton from "@mui/material/Skeleton";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Fragment, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { errorMessage } from "@/shared/api/errors";
import type { StoreConfig } from "@/shared/config/store-config";
import { EmptyState } from "@/shared/ui/EmptyState";
import { useCart } from "../CartProvider";
import type { CartLine } from "../types";
import { CartLineItem } from "./CartLineItem";
import { GiftLine } from "./GiftLine";
import { FreeShippingBar } from "./FreeShippingBar";
import { OrderSummary } from "./OrderSummary";

export function CartView({ store }: { store: StoreConfig }) {
  const { status } = useAuth();
  const { cart, lines, count, subtotal, discountAmount, hasIssues, loading, loadError, reload, setQuantity, remove, clear } = useCart();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  async function run(key: string, action: () => Promise<void>) {
    setBusyKey(key);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e, "No se pudo actualizar el carrito."));
    } finally {
      setBusyKey(null);
    }
  }

  if (loadError) {
    return (
      <Alert severity="error" action={<Button color="inherit" onClick={reload}>Reintentar</Button>}>{loadError}</Alert>
    );
  }

  if (loading) {
    return (
      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1fr 380px" } }}>
        <Stack gap={2}>{[0, 1].map((i) => <Skeleton key={i} variant="rounded" height={128} />)}</Stack>
        <Skeleton variant="rounded" height={280} />
      </Box>
    );
  }

  if (!lines.length) {
    return (
      <EmptyState title="Tu carrito está vacío" text="Agrega productos para verlos aquí." actionHref="/productos" actionLabel="Explorar productos" />
    );
  }

  return (
    <>
      <Box sx={{ display: "grid", gap: 3, alignItems: "start", gridTemplateColumns: { xs: "1fr", md: "1fr 380px" } }}>
        <Stack gap={2}>
          <FreeShippingBar store={store} subtotal={subtotal} />
          <Card sx={{ px: { xs: 2, sm: 3 } }}>
            {lines.map((line: CartLine, i) => (
              <Fragment key={line.key}>
                {i > 0 && <Divider />}
                <CartLineItem
                  line={line}
                  currency={store.currency}
                  busy={busyKey === line.key}
                  onQuantity={(q) => run(line.key, () => setQuantity(line, q))}
                  onRemove={() => run(line.key, () => remove(line))}
                />
              </Fragment>
            ))}
            {cart?.discount?.gift && (
              <Box sx={{ pb: 2.5, pt: lines.length ? 0 : 2.5 }}>
                <GiftLine gift={cart.discount.gift} promoName={cart.discount.name} />
              </Box>
            )}
          </Card>
          {status !== "authenticated" && (
            <Alert severity="info" icon={<ShoppingCartOutlined />}>
              Los precios se confirman al iniciar sesión. Tu carrito no se pierde.
            </Alert>
          )}
        </Stack>

        <OrderSummary
          store={store}
          subtotal={subtotal}
          discount={cart?.discount ?? null}
          priceDiscount={cart?.price_discount ?? null}
          discountAmount={discountAmount}
          itemCount={count}
          authenticated={status === "authenticated"}
          blocked={hasIssues}
          onClear={() => setConfirmClear(true)}
        />
      </Box>

      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)}>
        <DialogTitle>¿Vaciar el carrito?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">Se quitarán todos los productos.</Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setConfirmClear(false)}>Cancelar</Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => {
              setConfirmClear(false);
              run("all", clear);
            }}
          >
            Vaciar
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError("")} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="error" variant="filled" onClose={() => setError("")}>{error}</Alert>
      </Snackbar>
    </>
  );
}
