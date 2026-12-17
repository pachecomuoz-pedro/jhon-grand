import Chip from "@mui/material/Chip";
import type { PaymentStatus } from "./types";

const COLORS: Record<PaymentStatus, "default" | "success" | "warning" | "error" | "info"> = {
  requires_payment_method: "default", requires_action: "info", processing: "info", succeeded: "success",
  failed: "error", canceled: "default", partially_refunded: "warning", refunded: "warning", pending: "warning",
};

export function PaymentStatusChip({ status, label }: { status: PaymentStatus; label: string }) {
  return <Chip size="small" variant="outlined" color={COLORS[status] ?? "default"} label={label} />;
}
