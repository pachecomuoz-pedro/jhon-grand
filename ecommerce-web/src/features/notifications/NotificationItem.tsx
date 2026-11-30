"use client";

import CreditCardOutlined from "@mui/icons-material/CreditCardOutlined";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import LocalOfferOutlined from "@mui/icons-material/LocalOfferOutlined";
import WarehouseOutlined from "@mui/icons-material/WarehouseOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { timeAgo } from "@/shared/lib/date";
import type { AppNotification, NotificationKind } from "./types";

const ICONS: Record<NotificationKind, ReactNode> = {
  order: <ReceiptLongOutlined fontSize="small" />,
  payment: <CreditCardOutlined fontSize="small" />,
  promo: <LocalOfferOutlined fontSize="small" />,
  system: <InfoOutlined fontSize="small" />,
  stock: <WarehouseOutlined fontSize="small" />,
};

/** Contenido de un aviso (icono, título, mensaje y hace cuánto). Quien lo usa pone el contenedor clicable. */
export function NotificationItem({ n }: { n: AppNotification }) {
  return (
    <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start", width: "100%", textAlign: "left" }}>
      <Avatar sx={{ width: 34, height: 34, bgcolor: n.read ? "action.hover" : "primary.main", color: n.read ? "text.secondary" : "primary.contrastText" }}>
        {ICONS[n.kind] ?? ICONS.system}
      </Avatar>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography sx={{ fontWeight: n.read ? 500 : 700, fontSize: 14, lineHeight: 1.3 }}>{n.title}</Typography>
        {n.body && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, overflowWrap: "anywhere" }}>
            {n.body}
          </Typography>
        )}
        <Typography variant="caption" color="text.disabled" sx={{ display: "block", mt: 0.5 }}>
          {timeAgo(n.created_at)}
        </Typography>
      </Box>
      {!n.read && <Box aria-label="Sin leer" sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: "primary.main", mt: 0.75, flexShrink: 0 }} />}
    </Box>
  );
}
