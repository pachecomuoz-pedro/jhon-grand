"use client";

import LocalOfferOutlined from "@mui/icons-material/LocalOfferOutlined";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import { cartApi } from "../api";
import { useCart } from "../CartProvider";

/** Campo de cupón del carrito + aviso de la promoción que se está aplicando (solo una a la vez). */
export function CouponBox() {
  const { cart, setCart } = useCart();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!cart) return null;

  const discount = cart.discount;
  const couponActive = discount?.kind === "coupon";

  async function run(action: () => Promise<typeof cart>) {
    setBusy(true);
    setError("");
    try {
      setCart((await action())!);
      setCode("");
    } catch (e) {
      setError(errorMessage(e, "No se pudo aplicar el cupón."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap={1.5}>
      {cart.coupon_code && !couponActive ? (
        <Stack gap={0.5}>
          <Chip
            label={`Cupón ${cart.coupon_code}`}
            onDelete={() => run(cartApi.removeCoupon)}
            disabled={busy}
            size="small"
            sx={{ alignSelf: "flex-start" }}
          />
          {cart.coupon_error && <Typography variant="caption" color="text.secondary">{cart.coupon_error}</Typography>}
        </Stack>
      ) : couponActive ? (
        <Chip
          icon={<LocalOfferOutlined />}
          label={`Cupón ${discount?.code}`}
          onDelete={() => run(cartApi.removeCoupon)}
          disabled={busy}
          color="success"
          size="small"
          sx={{ alignSelf: "flex-start" }}
        />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) run(() => cartApi.applyCoupon(code.trim()));
          }}
        >
          <Stack direction="row" gap={1}>
            <TextField
              size="small"
              fullWidth
              placeholder="¿Tienes un cupón?"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 30))}
              error={!!error}
              helperText={error || undefined}
              slotProps={{ htmlInput: { "aria-label": "Código de cupón" } }}
            />
            <Button type="submit" variant="outlined" disabled={busy || !code.trim()} sx={{ alignSelf: "flex-start", height: 40 }}>
              Aplicar
            </Button>
          </Stack>
        </form>
      )}
    </Stack>
  );
}
