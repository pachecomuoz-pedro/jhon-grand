import type { Metadata } from "next";
import { LandingSections } from "@/features/landing/Sections";
import { getLanding } from "@/features/landing/server";
import { getStoreConfig } from "@/shared/api/config";
import { siteUrl } from "@/shared/seo/site";

export async function generateMetadata(): Promise<Metadata> {
  const [store, sections] = await Promise.all([getStoreConfig(), getLanding()]);
  const hero = sections.find((s) => s.key === "hero");
  const description = (hero?.key === "hero" && hero.data.subtitle) || store.slogan || undefined;
  return { title: { absolute: store.slogan ? `${store.name} | ${store.slogan}` : store.name }, description, alternates: { canonical: "/" } };
}

export default async function LandingPage() {
  const [store, sections] = await Promise.all([getStoreConfig(), getLanding()]);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Organization", name: store.name, url: siteUrl(),
    ...(store.logo ? { logo: store.logo } : {}),
    ...(store.contact.phone ? { telephone: store.contact.phone } : {}),
    ...(store.contact.email ? { email: store.contact.email } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <LandingSections sections={sections} store={store} />
    </>
  );
}
