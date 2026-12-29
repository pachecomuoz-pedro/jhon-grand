import type { Metadata } from "next";
import { LandingSections } from "@/features/landing/Sections";
import { getLanding } from "@/features/landing/server";
import { getStoreConfig } from "@/shared/api/config";
import { jsonLdHtml, shareImage, siteUrl } from "@/shared/seo/site";

export async function generateMetadata(): Promise<Metadata> {
  const [store, sections] = await Promise.all([getStoreConfig(), getLanding()]);
  const hero = sections.find((s) => s.key === "hero");
  const description = store.seo.homeDescription || (hero?.key === "hero" && hero.data.subtitle) || store.slogan || undefined;
  const title = store.seo.homeTitle || (store.slogan ? `${store.name} | ${store.slogan}` : store.name);
  return { title: { absolute: title }, description, alternates: { canonical: "/" }, openGraph: { title, description, url: "/", images: shareImage(store) } };
}

export default async function LandingPage() {
  const [store, sections] = await Promise.all([getStoreConfig(), getLanding()]);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Organization", name: store.name, url: siteUrl(),
    ...(store.logo ? { logo: store.logo } : {}),
    ...(store.contact.phone ? { telephone: store.contact.phone } : {}),
    ...(store.contact.email ? { email: store.contact.email } : {}),
    ...(store.contact.address ? { address: { "@type": "PostalAddress", streetAddress: store.contact.address, addressCountry: "MX" } } : {}),
    ...(store.contact.serviceArea ? { areaServed: store.contact.serviceArea } : {}),
    ...(store.description ? { description: store.description } : {}),
    ...(store.contact.phone || store.contact.email
      ? { contactPoint: { "@type": "ContactPoint", contactType: "ventas", availableLanguage: "es", ...(store.contact.phone ? { telephone: store.contact.phone } : {}), ...(store.contact.email ? { email: store.contact.email } : {}) } }
      : {}),
    ...(Object.values(store.social).some(Boolean) ? { sameAs: Object.values(store.social).filter(Boolean) } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <LandingSections sections={sections} store={store} />
    </>
  );
}
