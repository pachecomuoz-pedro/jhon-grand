"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorLines } from "@/shared/api/errors";
import { formatDate } from "@/shared/lib/date";
import { catalogApi } from "../api";
import { MOVEMENT_REASON_LABEL } from "../labels";
import type { AdminMovement } from "../types";

interface Props {
  open: boolean;
  variantId: number | null;
  title: string; // «Playera · M / Rojo»
  stock: number;
  onClose: () => void;
  /** Se llama con las existencias resultantes después de registrar un movimiento. */
  onStock: (variantId: number, stockAfter: number) => void;
}

const KINDS = [
  { id: "purchase", reason: "purchase", sign: 1, label: "Entrada: compra a proveedor" },
  { id: "return", reason: "return", sign: 1, label: "Entrada: devolución" },
  { id: "adjust_in", reason: "adjustment", sign: 1, label: "Ajuste: sumar" },
  { id: "adjust_out", reason: "adjustment", sign: -1, label: "Ajuste: restar" },
  { id: "damage", reason: "damage", sign: -1, label: "Salida: merma o pérdida" },
] as const;

export function StockDialog({ open, variantId, title, stock, onClose, onStock }: Props) {
  const [kindId, setKindId] = useState<(typeof KINDS)[number]["id"]>("purchase");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [current, setCurrent] = useState(stock);
  const [history, setHistory] = useState<AdminMovement[] | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || variantId === null) return;
    setKindId("purchase");
    setQuantity("");
    setNote("");
    setProblems([]);
    setCurrent(stock);
    setHistory(null);
    catalogApi.movements(variantId).then((d) => setHistory(d.results)).catch(() => setHistory([]));
    // Solo al abrir: «stock» cambia después de registrar y no debe reiniciar el formulario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, variantId]);

  const kind = KINDS.find((k) => k.id === kindId)!;
  const amount = Math.floor(Number(quantity) || 0);
  const after = current + kind.sign * amount;
  const invalid = amount < 1 || after < 0;

  async function submit() {
    if (variantId === null || invalid) return;
    setBusy(true);
    setProblems([]);
    try {
      const movement = await catalogApi.createMovement({ variant: variantId, quantity: kind.sign * amount, reason: kind.reason, note: note.trim() });
      setCurrent(movement.stock_after);
      onStock(variantId, movement.stock_after);
      setHistory((h) => [movement, ...(h ?? [])]);
      setQuantity("");
      setNote("");
    } catch (e) {
      setProblems(errorLines(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>
        Ajustar existencias
        <Typography variant="body2" color="text.secondary">{title}</Typography>
      </DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ pt: 1 }}>
          <Stack direction="row" gap={1.5} alignItems="center">
            <Typography color="text.secondary">Existencias actuales</Typography>
            <Chip label={current} color={current === 0 ? "error" : "default"} />
          </Stack>
          {problems.length > 0 && <Alert severity="error">{problems.join(" ")}</Alert>}
          <TextField select label="Tipo de movimiento" value={kindId} onChange={(e) => setKindId(e.target.value as typeof kindId)}>
            {KINDS.map((k) => <MenuItem key={k.id} value={k.id}>{k.label}</MenuItem>)}
          </TextField>
          <TextField label="Cantidad" type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)} slotProps={{ htmlInput: { min: 1 } }}
            error={amount > 0 && after < 0} helperText={amount > 0 ? (after < 0 ? `Solo hay ${current} en existencia.` : `Quedarán ${after}`) : " "} />
          <TextField label="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value.slice(0, 255))} />
          <Button variant="contained" onClick={submit} disabled={busy || invalid} sx={{ alignSelf: "flex-start" }}>{busy ? "Registrando…" : "Registrar movimiento"}</Button>

          <Divider />
          <Typography variant="h4">Historial</Typography>
          {history === null ? <Skeleton variant="rounded" height={80} /> : !history.length ? (
            <Typography color="text.secondary">Sin movimientos todavía.</Typography>
          ) : (
            <Stack gap={1.25} sx={{ maxHeight: 260, overflowY: "auto" }}>
              {history.map((m) => (
                <Stack key={m.id} direction="row" justifyContent="space-between" gap={2}>
                  <Box>
                    <Typography sx={{ fontWeight: 600 }}>{MOVEMENT_REASON_LABEL[m.reason] ?? m.reason}</Typography>
                    <Typography variant="caption" color="text.secondary">{formatDate(m.created_at)}{m.note ? ` · ${m.note}` : ""}</Typography>
                  </Box>
                  <Box sx={{ textAlign: "right" }}>
                    <Typography sx={{ fontWeight: 700 }} color={m.quantity > 0 ? "success.main" : "error.main"}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</Typography>
                    <Typography variant="caption" color="text.secondary">quedan {m.stock_after}</Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}><Button color="inherit" onClick={onClose}>Cerrar</Button></DialogActions>
    </Dialog>
  );
}
