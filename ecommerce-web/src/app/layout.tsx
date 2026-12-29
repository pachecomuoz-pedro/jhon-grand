import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getStoreConfig } from "@/shared/api/config";
import { fontVariables } from "@/shared/theme/fonts";
import { shareImage, siteUrl } from "@/shared/seo/site";
import { Analytics } from "@/shared/analytics/Analytics";
import { Providers } from "./providers";

// La tienda se pinta con la configuración de ESTE momento (no la del build): una imagen sirve a todas las tiendas.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const store = await getStoreConfig();
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: store.name, template: `%s | ${store.name}` },
    description: store.description || store.slogan || undefined,
    openGraph: { siteName: store.name, locale: "es_MX", type: "website", images: shareImage(store) },
    twitter: { card: "summary_large_image", images: shareImage(store) },
    icons: store.favicon ? { icon: store.favicon } : undefined,
    verification: store.seo.searchConsole ? { google: store.seo.searchConsole } : undefined,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const store = await getStoreConfig();
  return (
    <html lang="es-MX" className={fontVariables}>
      <body>
        <Providers theme={store.theme}>{children}</Providers>
        <Analytics id={store.seo.analyticsId} />
      </body>
    </html>
  );
}
