import Add from "@mui/icons-material/Add";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import Remove from "@mui/icons-material/Remove";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { formatMoney } from "@/shared/lib/money";
import type { CartLine } from "../types";

interface Props {
  line: CartLine;
  currency: string;
  busy: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}

const MAX_QTY = 99;

export function CartLineItem({ line, currency, busy, onQuantity, onRemove }: Props) {
  const options = Object.entries(line.options).map(([k, v]) => `${k}: ${v}`).join(" · ");
  return (
    <Box sx={{ py: 2.5, opacity: busy ? 0.6 : 1, transition: "opacity .15s" }}>
      <Stack direction="row" gap={2}>
        <Box sx={{ flex: "0 0 auto", width: { xs: 80, sm: 104 }, height: { xs: 80, sm: 104 }, borderRadius: 3, overflow: "hidden", bgcolor: "background.subtle", border: 1, borderColor: "divider" }}>
          {line.image && <Box component="img" src={line.image} alt={line.name} sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
        </Box>
        <Stack sx={{ flex: 1, minWidth: 0 }} gap={0.5}>
          <Stack direction="row" justifyContent="space-between" gap={1}>
            {line.slug ? (
              <Link href={`/producto/${line.slug}`} color="text.primary" sx={{ fontWeight: 700 }}>{line.name}</Link>
            ) : (
              <Typography sx={{ fontWeight: 700 }}>{line.name}</Typography>
            )}
            <IconButton onClick={onRemove} disabled={busy} aria-label={`Quitar ${line.name}`} size="small" sx={{ alignSelf: "flex-start" }}>
              <DeleteOutline />
            </IconButton>
          </Stack>
          {options && <Typography variant="body2" color="text.secondary">{options}</Typography>}
          <Typography variant="body2" color="text.secondary">{formatMoney(line.unitPrice, currency)} c/u</Typography>

          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 1 }}>
            <Stack direction="row" alignItems="center" sx={{ border: 1, borderColor: "divider", borderRadius: 3 }}>
              <IconButton size="small" disabled={busy || line.quantity <= 1} onClick={() => onQuantity(line.quantity - 1)} aria-label="Menos"><Remove fontSize="small" /></IconButton>
              <Typography sx={{ minWidth: 32, textAlign: "center", fontWeight: 700 }}>{line.quantity}</Typography>
              <IconButton size="small" disabled={busy || line.quantity >= MAX_QTY} onClick={() => onQuantity(line.quantity + 1)} aria-label="Más"><Add fontSize="small" /></IconButton>
            </Stack>
            <Typography sx={{ fontWeight: 800, fontSize: "1.0625rem" }}>{formatMoney(line.lineTotal, currency)}</Typography>
          </Stack>
        </Stack>
      </Stack>
      {line.issue && <Alert severity="warning" sx={{ mt: 1.5 }}>{line.issue}</Alert>}
    </Box>
  );
}
