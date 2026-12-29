"use client";

import Script from "next/script";
import { useEffect } from "react";
import { track } from "./track";

/**
 * Carga GA4 solo si la tienda tiene un ID (Configuración → Google y redes) y mide los clics en teléfono y WhatsApp.
 * IP anonimizada, sin señales de publicidad y sin identificadores de usuario.
 */
export function Analytics({ id }: { id: string }) {
  useEffect(() => {
    if (!id) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      const href = a?.getAttribute("href") ?? "";
      if (href.startsWith("tel:")) track("click_telefono");
      else if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\b/.test(href)) track("click_whatsapp");
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [id]);

  if (!id || !/^G-[A-Z0-9]{4,12}$/.test(id)) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <Script id="ga4-init" strategy="afterInteractive">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        window.gtag = gtag;
        gtag('js', new Date());
        gtag('config', '${id}', { anonymize_ip: true, allow_google_signals: false, allow_ad_personalization_signals: false });
      `}</Script>
    </>
  );
}
