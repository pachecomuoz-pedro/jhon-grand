import Box from "@mui/material/Box";
import type { ReactNode } from "react";
import { getRootCategories } from "@/features/catalog/server";
import { LandingHeader } from "@/features/landing/LandingHeader";
import { getLanding } from "@/features/landing/server";
import { Footer } from "@/features/store-shell/Footer";
import { getStoreConfig } from "@/shared/api/config";

export default async function LandingLayout({ children }: { children: ReactNode }) {
  const [store, sections, categories] = await Promise.all([getStoreConfig(), getLanding(), getRootCategories()]);
  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column", scrollBehavior: "smooth" }}>
      <LandingHeader store={store} sections={sections} />
      <Box component="main" sx={{ flex: 1 }}>{children}</Box>
      <Footer store={store} categories={categories} />
    </Box>
  );
}
