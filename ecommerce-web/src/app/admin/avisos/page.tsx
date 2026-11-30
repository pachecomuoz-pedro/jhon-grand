import type { Metadata } from "next";
import { NotificationsList } from "@/features/notifications/NotificationsList";

export const metadata: Metadata = { title: "Mis avisos" };

export default function StaffNoticesPage() {
  return <NotificationsList />;
}
