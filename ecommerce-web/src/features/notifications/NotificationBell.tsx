"use client";

import NotificationsNoneOutlined from "@mui/icons-material/NotificationsNoneOutlined";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Popover from "@mui/material/Popover";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { notificationsApi } from "./api";
import { NotificationItem } from "./NotificationItem";
import { useNotifications } from "./NotificationsProvider";
import type { AppNotification } from "./types";
import { useOpenNotification } from "./useOpenNotification";

const LATEST = 8;

/** Campana del encabezado: número de avisos sin leer y, al tocarla, los más recientes. Solo con sesión. */
export function NotificationBell({ allHref = "/cuenta/notificaciones" }: { allHref?: string }) {
  const { status } = useAuth();
  const { unread, refresh, clear } = useNotifications();
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [failed, setFailed] = useState(false);

  const markLocal = useCallback((read: AppNotification) => setItems((list) => list?.map((x) => (x.id === read.id ? read : x)) ?? list), []);
  const open = useOpenNotification(markLocal);

  if (status !== "authenticated") return null;

  const load = async () => {
    setFailed(false);
    try {
      const page = await notificationsApi.list(1);
      setItems(page.results.slice(0, LATEST));
    } catch {
      setFailed(true);
    }
  };

  const close = () => setAnchor(null);
  const readAll = async () => {
    clear();
    setItems((list) => list?.map((n) => ({ ...n, read: true })) ?? list);
    try {
      await notificationsApi.readAll();
    } catch {
      void refresh();
    }
  };

  return (
    <>
      <IconButton
        aria-label={unread ? `Notificaciones, ${unread} sin leer` : "Notificaciones"}
        onClick={(e) => {
          setAnchor(e.currentTarget);
          setItems(null);
          void load();
          void refresh();
        }}
      >
        <Badge badgeContent={unread} color="secondary" max={99}>
          <NotificationsNoneOutlined />
        </Badge>
      </IconButton>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: { xs: "calc(100vw - 24px)", sm: 380 }, maxWidth: 380, mt: 1 } } }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2, py: 1.25 }}>
          <Typography variant="h4">Notificaciones</Typography>
          <Button size="small" disabled={!unread} onClick={readAll}>Marcar todas como leídas</Button>
        </Stack>
        <Divider />
        <Box sx={{ maxHeight: 420, overflowY: "auto" }}>
          {items === null && !failed && (
            <Stack gap={1.5} sx={{ p: 2 }}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={52} />)}</Stack>
          )}
          {failed && (
            <Box sx={{ p: 3, textAlign: "center" }}>
              <Typography color="text.secondary" sx={{ mb: 1 }}>No pudimos cargar tus avisos.</Typography>
              <Button size="small" onClick={() => { setItems(null); void load(); }}>Reintentar</Button>
            </Box>
          )}
          {items && items.length === 0 && (
            <Box sx={{ p: 4, textAlign: "center" }}>
              <NotificationsNoneOutlined sx={{ fontSize: 40, color: "text.disabled" }} />
              <Typography color="text.secondary">Aún no tienes avisos.</Typography>
            </Box>
          )}
          {items?.map((n) => (
            <ButtonBase
              key={n.id}
              onClick={() => { close(); void open(n); }}
              sx={{ display: "block", width: "100%", px: 2, py: 1.5, bgcolor: n.read ? "transparent" : "action.hover", "&:hover": { bgcolor: "action.selected" }, borderBottom: 1, borderColor: "divider" }}
            >
              <NotificationItem n={n} />
            </ButtonBase>
          ))}
        </Box>
        <Box sx={{ p: 1, textAlign: "center" }}>
          <Button fullWidth onClick={() => { close(); router.push(allHref); }}>Ver todas</Button>
        </Box>
      </Popover>
    </>
  );
}
