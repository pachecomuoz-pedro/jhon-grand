import type { MetadataRoute } from "next";
import { siteUrl } from "@/shared/seo/site";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/cuenta", "/carrito", "/checkout", "/ingresar", "/registro", "/recuperar", "/restablecer-contrasena", "/buscar"] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
