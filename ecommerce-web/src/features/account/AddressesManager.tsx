"use client";

import AddIcon from "@mui/icons-material/Add";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState } from "react";
import { addressesApi } from "@/features/addresses/api";
import { AddressDialog } from "@/features/addresses/AddressDialog";
import { formatAddress } from "@/features/addresses/format";
import type { Address } from "@/features/addresses/types";
import { errorMessage } from "@/shared/api/errors";
import { EmptyState } from "@/shared/ui/EmptyState";

export function AddressesManager() {
  const [list, setList] = useState<Address[] | null>(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<{ open: boolean; address: Address | null }>({ open: false, address: null });
  const [toDelete, setToDelete] = useState<Address | null>(null);

  const load = useCallback(() => {
    addressesApi.list().then(setList).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  async function act(action: () => Promise<unknown>) {
    setError("");
    try {
      await action();
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (list === null) return error ? <Alert severity="error">{error}</Alert> : <Skeleton variant="rounded" height={160} />;

  return (
    <Stack gap={2}>
      {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
      <Box>
        <Button startIcon={<AddIcon />} variant="contained" onClick={() => setDialog({ open: true, address: null })}>Agregar dirección</Button>
      </Box>

      {!list.length ? (
        <EmptyState title="Sin direcciones guardadas" text="Agrega una para comprar más rápido." />
      ) : (
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
          {list.map((a) => (
            <Card key={a.id} sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 1 }}>
              <Stack direction="row" gap={1} alignItems="center">
                <Typography variant="h4">{a.label}</Typography>
                {a.is_default && <Chip label="Principal" color="primary" size="small" />}
              </Stack>
              <Typography variant="body2">{a.recipient_name} · {a.phone}</Typography>
              <Typography variant="body2" color="text.secondary">{formatAddress(a)}</Typography>
              {a.references && <Typography variant="body2" color="text.secondary">Ref.: {a.references}</Typography>}
              <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: "auto", pt: 1 }}>
                <Button size="small" color="inherit" onClick={() => setDialog({ open: true, address: a })}>Editar</Button>
                {!a.is_default && <Button size="small" color="inherit" onClick={() => act(() => addressesApi.update(a.id, { is_default: true }))}>Hacer principal</Button>}
                <Button size="small" color="error" onClick={() => setToDelete(a)}>Eliminar</Button>
              </Stack>
            </Card>
          ))}
        </Box>
      )}

      <AddressDialog open={dialog.open} address={dialog.address} onClose={() => setDialog({ open: false, address: null })} onSaved={load} />

      <Dialog open={!!toDelete} onClose={() => setToDelete(null)}>
        <DialogTitle>¿Eliminar «{toDelete?.label}»?</DialogTitle>
        <DialogContent><Typography color="text.secondary">Tus pedidos anteriores conservan su dirección.</Typography></DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setToDelete(null)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={() => { const a = toDelete!; setToDelete(null); act(() => addressesApi.remove(a.id)); }}>Eliminar</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
