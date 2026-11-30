import type { Metadata } from "next";
import { NotificationsAdmin } from "@/features/admin/notifications/NotificationsAdmin";

export const metadata: Metadata = { title: "Notificaciones" };

export default function AdminNotificationsPage() {
  return <NotificationsAdmin />;
}
