"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { usePathname } from "next/navigation";
import { buyBlockReason } from "@/features/auth/types";
import { useAuth } from "@/features/auth/AuthProvider";

/** Aviso fijo para clientes cuya cuenta aún no puede comprar (en revisión, rechazada o sin correo confirmado). */
export function AccountBanner() {
  const { user } = useAuth();
  const pathname = usePathname();
  const reason = buyBlockReason(user);
  if (!reason || pathname.startsWith("/solicitud") || pathname.startsWith("/verificar-correo")) return null;
  const status = user?.account?.status;
  return (
    <Alert
      severity={status === "rejected" ? "warning" : "info"}
      icon={false}
      sx={{ borderRadius: 0, justifyContent: "center", "& .MuiAlert-message": { textAlign: "center" } }}
      action={<Button href="/solicitud" color="inherit" size="small">{status === "rejected" ? "Corregir solicitud" : "Ver estado"}</Button>}
    >
      {reason}
    </Alert>
  );
}
