"use client";

import DeleteOutline from "@mui/icons-material/DeleteOutline";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Pagination from "@mui/material/Pagination";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import type { Paginated } from "@/shared/api/types";
import { EmptyState } from "@/shared/ui/EmptyState";
import { notificationsApi } from "./api";
import { NotificationItem } from "./NotificationItem";
import { useNotifications } from "./NotificationsProvider";
import type { AppNotification } from "./types";
import { useOpenNotification } from "./useOpenNotification";

const PAGE_SIZE = 20;

/** Todos los avisos del cliente, con filtro de no leídos, marcar todo como leído y borrar. */
export function NotificationsList() {
  const { unread, refresh, clear } = useNotifications();
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [data, setData] = useState<Paginated<AppNotification> | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError("");
    notificationsApi.list(page, unreadOnly).then(setData).catch((e) => setError(errorMessage(e)));
  }, [page, unreadOnly, attempt]);

  const markLocal = useCallback(
    (read: AppNotification) => setData((d) => (d ? { ...d, results: d.results.map((x) => (x.id === read.id ? read : x)) } : d)),
    [],
  );
  const open = useOpenNotification(markLocal);

  const readAll = async () => {
    clear();
    setData((d) => (d ? { ...d, results: d.results.map((n) => ({ ...n, read: true })) } : d));
    try {
      await notificationsApi.readAll();
    } catch (e) {
      setError(errorMessage(e));
      void refresh();
    }
  };

  const remove = async (n: AppNotification) => {
    try {
      await notificationsApi.remove(n.id);
      setAttempt((x) => x + 1);
      void refresh();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  if (error && !data) return <Alert severity="error" action={<Button color="inherit" onClick={() => setAttempt((n) => n + 1)}>Reintentar</Button>}>{error}</Alert>;
  if (!data) return <Stack gap={1.5}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={80} />)}</Stack>;

  const pages = Math.ceil(data.count / PAGE_SIZE);
  return (
    <Stack gap={2}>
      {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <FormControlLabel control={<Switch checked={unreadOnly} onChange={(e) => { setPage(1); setUnreadOnly(e.target.checked); }} />} label="Solo no leídas" />
        <Button disabled={!unread} onClick={readAll}>Marcar todas como leídas</Button>
      </Stack>

      {!data.count ? (
        <EmptyState
          title={unreadOnly ? "No tienes avisos sin leer" : "Aún no tienes avisos"}
          text={unreadOnly ? "Estás al día." : "Aquí verás el estado de tus pedidos, tus pagos y las novedades de la tienda."}
        />
      ) : (
        data.results.map((n) => (
          <Card key={n.id} sx={{ position: "relative", bgcolor: n.read ? "background.paper" : "action.hover" }}>
            <CardActionArea onClick={() => void open(n)} sx={{ p: 2, pr: 7 }}>
              <NotificationItem n={n} />
            </CardActionArea>
            <Box sx={{ position: "absolute", top: 8, right: 8 }}>
              <IconButton size="small" aria-label="Quitar aviso" onClick={() => void remove(n)}><DeleteOutline fontSize="small" /></IconButton>
            </Box>
          </Card>
        ))
      )}

      {pages > 1 && <Pagination count={pages} page={page} onChange={(_, p) => setPage(p)} color="primary" sx={{ display: "flex", justifyContent: "center", mt: 2 }} />}
    </Stack>
  );
}
