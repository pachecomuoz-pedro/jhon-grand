import Chip from "@mui/material/Chip";

const COLORS: Record<string, "warning" | "info" | "primary" | "success" | "error"> = {
  pending: "warning", confirmed: "info", preparing: "info", ready: "primary", shipped: "primary", delivered: "success", cancelled: "error",
};

export function StatusChip({ status, label }: { status: string; label: string }) {
  return <Chip label={label} color={COLORS[status] ?? "default"} size="small" />;
}
