"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { notificationsApi } from "./api";
import { linkTarget } from "./link";
import { useNotifications } from "./NotificationsProvider";
import type { AppNotification } from "./types";

/** Al tocar un aviso: lo marca como leído y lleva a su enlace (si tiene). Devuelve el aviso ya leído. */
export function useOpenNotification(onRead?: (n: AppNotification) => void) {
  const router = useRouter();
  const { adjust } = useNotifications();
  return useCallback(
    async (n: AppNotification) => {
      if (!n.read) {
        adjust(-1);
        onRead?.({ ...n, read: true });
        notificationsApi.markRead(n.id).catch(() => adjust(1));
      }
      const target = linkTarget(n.link);
      if (target?.type === "internal") router.push(target.href);
      else if (target?.type === "external") window.open(target.href, "_blank", "noopener,noreferrer");
    },
    [adjust, onRead, router],
  );
}
