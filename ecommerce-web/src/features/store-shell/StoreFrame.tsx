import Box from "@mui/material/Box";
import type { ReactNode } from "react";
import { getRootCategories } from "@/features/catalog/server";
import { getStoreConfig } from "@/shared/api/config";
import { AccountBanner } from "./AccountBanner";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { Maintenance } from "./Maintenance";

/**
 * Marco de la tienda: encabezado, contenido y pie.
 * `blockOnMaintenance=false` se usa en ingreso/registro para que el personal pueda entrar
 * aunque la tienda esté en mantenimiento.
 */
export async function StoreFrame({ children, blockOnMaintenance = true }: { children: ReactNode; blockOnMaintenance?: boolean }) {
  const [store, categories] = await Promise.all([getStoreConfig(), getRootCategories()]);
  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header store={store} categories={categories} />
      <AccountBanner />
      <Box component="main" sx={{ flex: 1 }}>
        {blockOnMaintenance && store.modules.maintenance ? <Maintenance storeName={store.name} /> : children}
      </Box>
      <Footer store={store} categories={categories} />
    </Box>
  );
}
