import type { Metadata } from "next";
import { NotificationsList } from "@/features/notifications/NotificationsList";

export const metadata: Metadata = { title: "Notificaciones" };

export default function NotificationsPage() {
  return <NotificationsList />;
}
