"use client";

import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { CardElement } from "@stripe/react-stripe-js";

export interface CardFieldState {
  complete: boolean;
  error: string;
}

/** Campo de tarjeta de Stripe: los datos viajan directo a Stripe, nunca pasan por esta tienda. */
export function CardField({ onChange }: { onChange: (state: CardFieldState) => void }) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        p: 1.75, border: 1, borderColor: "divider", borderRadius: 2, bgcolor: "background.paper",
        "&:focus-within": { borderColor: "primary.main" },
      }}
    >
      <CardElement
        options={{
          hidePostalCode: true,
          style: {
            base: {
              fontSize: "16px",
              color: theme.palette.text.primary,
              "::placeholder": { color: theme.palette.text.disabled },
            },
            invalid: { color: theme.palette.error.main },
          },
        }}
        onChange={(e) => onChange({ complete: e.complete, error: e.error?.message ?? "" })}
      />
    </Box>
  );
}
