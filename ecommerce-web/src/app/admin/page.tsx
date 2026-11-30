import { AdminDashboard } from "@/features/admin/AdminDashboard";
import { getStoreConfig } from "@/shared/api/config";

export default async function AdminHome() {
  const store = await getStoreConfig();
  return <AdminDashboard currency={store.currency} />;
}
