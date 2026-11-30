"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { can } from "@/features/admin/permissions";
import { brandName } from "@/features/payments/brand";
import { PaymentStatusChip } from "@/features/payments/PaymentStatusChip";
import type { StaffPayment } from "@/features/payments/types";
import { formatDate } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { adminPaymentsApi } from "./api";
import { PaymentDialog } from "./PaymentDialog";

/** Intentos de cobro de un pedido con tarjeta, dentro del detalle del pedido. `version` fuerza recargar. */
export function OrderPayments({ number, currency, version }: { number: string; currency: string; version?: string }) {
  const { user } = useAuth();
  const [list, setList] = useState<StaffPayment[] | null>(null);
  const [open, setOpen] = useState<StaffPayment | null>(null);

  const load = useCallback(() => {
    adminPaymentsApi.list({ order: number }).then((d) => setList(d.results)).catch(() => setList([]));
  }, [number]);
  useEffect(load, [load, version]);

  // Quien no tiene permiso de ver pagos (p. ej. catálogo) ni llega aquí: el servidor responde vacío o 403.
  if (!list || !list.length) return null;
  return (
    <Box>
      <Typography variant="overline" color="text.secondary">Pagos con tarjeta</Typography>
      <Stack gap={1} sx={{ mt: 0.5 }}>
        {list.map((p) => (
          <Stack key={p.id} direction="row" justifyContent="space-between" alignItems="center" gap={1}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600 }}>
                {formatMoney(p.amount, currency)}{p.card_last4 ? ` · ${brandName(p.card_brand)} ${p.card_last4}` : ""}
              </Typography>
              <Typography variant="caption" color="text.secondary">{formatDate(p.created_at)}</Typography>
            </Box>
            <Stack direction="row" gap={1} alignItems="center">
              <PaymentStatusChip status={p.status} label={p.status_display} />
              <Button size="small" color="inherit" onClick={() => setOpen(p)}>Detalle</Button>
            </Stack>
          </Stack>
        ))}
      </Stack>
      <PaymentDialog
        payment={open}
        canRefund={can(user, "settings")}
        onClose={() => setOpen(null)}
        onChanged={(updated) => { setOpen(updated); load(); }}
      />
    </Box>
  );
}
