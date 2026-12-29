import AcUnitRounded from "@mui/icons-material/AcUnitRounded";
import ArrowForwardRounded from "@mui/icons-material/ArrowForwardRounded";
import EmailOutlined from "@mui/icons-material/EmailOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import LocalPharmacyOutlined from "@mui/icons-material/LocalPharmacyOutlined";
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import PhoneOutlined from "@mui/icons-material/PhoneOutlined";
import PlaceOutlined from "@mui/icons-material/PlaceOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import ShieldOutlined from "@mui/icons-material/ShieldOutlined";
import SupportAgentOutlined from "@mui/icons-material/SupportAgentOutlined";
import VerifiedOutlined from "@mui/icons-material/VerifiedOutlined";
import WhatsApp from "@mui/icons-material/WhatsApp";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ElementType, ReactNode } from "react";
import type { StoreConfig } from "@/shared/config/store-config";
import { DarkSurface } from "@/shared/theme/DarkSurface";
import { tokens } from "@/shared/theme/tokens";
import { HeroOverlay } from "./HeroOverlay";
import { StaffNotice } from "./StaffNotice";
import { BackgroundVideo, VideoPlayer } from "./Media";
import { NAV, type IconName, type LandingSection } from "./types";

const ICONS: Record<IconName, ElementType> = {
  verified: VerifiedOutlined, cold: AcUnitRounded, truck: LocalShippingOutlined, shield: ShieldOutlined,
  support: SupportAgentOutlined, inventory: Inventory2Outlined, receipt: ReceiptLongOutlined, pharmacy: LocalPharmacyOutlined,
};

const wrap = { maxWidth: `${tokens.containerMaxWidth}px !important` };
const sectionSx = { py: { xs: 7, md: 11 } };

type Of<K extends LandingSection["key"]> = Extract<LandingSection, { key: K }>["data"];

function Heading({ title, subtitle, center = true, light }: { title: string; subtitle?: string; center?: boolean; light?: boolean }) {
  if (!title && !subtitle) return null;
  return (
    <Box sx={{ textAlign: center ? "center" : "left", maxWidth: 760, mx: center ? "auto" : 0, mb: { xs: 4, md: 6 } }}>
      {title && <Typography variant="h2" sx={{ fontSize: { xs: "1.75rem", md: "2.4rem" } }}>{title}</Typography>}
      {/* Filete dorado de la marca bajo el título */}
      <Box sx={{ width: 56, height: 3, borderRadius: 2, bgcolor: "secondary.main", mt: 1.5, mx: center ? "auto" : 0 }} />
      {subtitle && <Typography sx={{ mt: 2, color: light ? "text.secondary" : "text.secondary", fontSize: { xs: 16, md: 18 } }}>{subtitle}</Typography>}
    </Box>
  );
}

function Action({ label, href, variant = "contained" }: { label: string; href: string; variant?: "contained" | "outlined" }) {
  if (!label || !href) return null;
  const external = /^https?:\/\//.test(href);
  return (
    <Button href={href} variant={variant} size="large" endIcon={variant === "contained" ? <ArrowForwardRounded /> : undefined}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {label}
    </Button>
  );
}

/* ------------------------------------------------------------------ Portada */
function Hero({ data, store }: { data: Of<"hero">; store: StoreConfig }) {
  const fileVideo = data.video?.provider === "file" ? data.video.src : null;
  return (
    <DarkSurface theme={store.theme} sx={{ position: "relative", overflow: "hidden", isolation: "isolate" }}>
      {data.image && <Box component="img" src={data.image} srcSet={data.image_srcset} sizes="100vw" fetchPriority="high" alt="" sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: -2 }} />}
      {fileVideo && <Box sx={{ position: "absolute", inset: 0, zIndex: -2 }}><BackgroundVideo src={fileVideo} poster={data.image} /></Box>}
      <HeroOverlay hasMedia={!!(data.image || fileVideo)} />
      <Container maxWidth={false} sx={{ ...wrap, py: { xs: 8, md: 14 } }}>
        <Stack gap={3} sx={{ maxWidth: 780 }}>
          {data.eyebrow && <Typography sx={{ color: "primary.main", fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", fontSize: 13 }}>{data.eyebrow}</Typography>}
          <Typography variant="h1" sx={{ fontSize: { xs: "2.1rem", md: "3.6rem" }, lineHeight: 1.1, color: "text.primary" }}>{data.title}</Typography>
          {data.subtitle && <Typography sx={{ fontSize: { xs: 17, md: 20 }, color: "text.secondary", maxWidth: 640 }}>{data.subtitle}</Typography>}
          <Stack direction={{ xs: "column", sm: "row" }} gap={2} sx={{ pt: 1 }}>
            <Action label={data.primary_label} href={data.primary_link} />
            <Action label={data.secondary_label} href={data.secondary_link} variant="outlined" />
          </Stack>
        </Stack>
        {data.stats.length > 0 && (
          <Box sx={{ mt: { xs: 6, md: 9 }, display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: `repeat(${Math.min(data.stats.length, 2)}, 1fr)`, md: `repeat(${data.stats.length}, 1fr)` } }}>
            {data.stats.map((s, i) => (
              <Box key={i} sx={{ p: 2.5, borderRadius: 2, border: "1px solid rgba(255,255,255,.12)", borderTop: "3px solid", borderTopColor: "primary.main", bgcolor: "rgba(255,255,255,.05)", backdropFilter: "blur(6px)" }}>
                <Typography variant="h3" component="p" sx={{ color: "primary.main", fontSize: { xs: "1.4rem", md: "1.7rem" } }}>{s.value}</Typography>
                <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.5 }}>{s.label}</Typography>
              </Box>
            ))}
          </Box>
        )}
      </Container>
    </DarkSurface>
  );
}

/* -------------------------------------------------------------- Líneas */
function Lines({ data }: { data: Of<"lines"> }) {
  return (
    <Box id={NAV.lines!.id} component="section" sx={{ ...sectionSx, scrollMarginTop: 80 }}>
      <Container maxWidth={false} sx={wrap}>
        <Heading title={data.title} subtitle={data.subtitle} />
        <Box
          sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 3,
            "& > *": {
              boxSizing: "border-box",
              flex: {
                xs: "0 1 70%",
                sm: "0 1 calc((80% - 24px) / 2)",
                md: "0 1 calc((80% - 48px) / 3)",
                lg: "0 1 calc((100% - 96px) / 5)",
              },
            },
          }}
        >
          {data.items.map((it, i) => (
            <Box key={i} component={it.link ? "a" : "div"} {...(it.link ? { href: it.link } : {})}
              sx={{
                display: "flex", flexDirection: "column", textDecoration: "none", color: "inherit", bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: 3, overflow: "hidden", boxShadow: tokens.shadow.card,
                transition: "transform .2s, box-shadow .2s, border-color .2s", "&:hover": { transform: "translateY(-3px)", boxShadow: tokens.shadow.hover, borderColor: "secondary.main" }
              }}>
              <Box sx={{ bgcolor: "primary.main", display: "grid", placeItems: "center", overflow: "hidden" }}>
                {it.image
                  ? <Box component="img" src={it.image} srcSet={it.image_srcset} sizes="(max-width: 600px) 90vw, 320px" alt={it.title} loading="lazy" sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : <Typography variant="h2" component="span" aria-hidden sx={{ color: "secondary.main", fontSize: "3rem" }}>{it.title.charAt(0)}</Typography>}
              </Box>
              <Stack gap={0.75} sx={{ p: 2.5, flex: 1 }}>
                <Typography variant="h4" component="h3">{it.title}</Typography>
                {it.description && <Typography variant="body2" color="text.secondary">{it.description}</Typography>}
              </Stack>
            </Box>
          ))}
        </Box>
      </Container>
    </Box>
  );
}

/* ------------------------------------------------------------ Diferenciales */
function Differentials({ data }: { data: Of<"differentials"> }) {
  return (
    <Box id={NAV.differentials!.id} component="section" sx={{ ...sectionSx, bgcolor: "background.subtle", scrollMarginTop: 80 }}>
      <Container maxWidth={false} sx={wrap}>
        <Heading title={data.title} subtitle={data.subtitle} />
        <Box sx={{ display: "grid", gap: { xs: 4, md: 6 }, gridTemplateColumns: data.image ? { xs: "1fr", md: "1.2fr 1fr" } : "1fr", alignItems: "center" }}>
          <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: data.image ? "repeat(2, 1fr)" : "repeat(4, 1fr)" } }}>
            {data.items.map((it, i) => {
              const Icon = ICONS[(it.icon || "verified") as IconName] ?? VerifiedOutlined;
              return (
                <Stack key={i} direction="row" gap={2} alignItems="flex-start">
                  <Box sx={{ flex: "0 0 52px", width: 52, height: 52, borderRadius: "50%", bgcolor: "primary.main", color: "secondary.main", display: "grid", placeItems: "center" }}>
                    <Icon />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="h4" component="h3">{it.title}</Typography>
                    {it.description && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{it.description}</Typography>}
                  </Box>
                </Stack>
              );
            })}
          </Box>
          {data.image && <Box component="img" src={data.image} srcSet={data.image_srcset} sizes="(max-width: 900px) 100vw, 480px" alt={data.title} loading="lazy" sx={{ width: "100%", borderRadius: 3, boxShadow: tokens.shadow.overlay, objectFit: "cover", maxHeight: 520 }} />}
        </Box>
      </Container>
    </Box>
  );
}

/* ------------------------------------------------------------------ Video */
function VideoSection({ data, store }: { data: Of<"video">; store: StoreConfig }) {
  if (!data.video) return null;
  return (
    <DarkSurface theme={store.theme} component="div" sx={sectionSx}>
      <Container maxWidth={false} sx={{ ...wrap }}>
        <Heading title={data.title} subtitle={data.subtitle} />
        <Box sx={{ maxWidth: 960, mx: "auto" }}><VideoPlayer video={data.video} poster={data.poster} title={data.title || "Video"} /></Box>
      </Container>
    </DarkSurface>
  );
}

/* ------------------------------------------------------------ Cómo funciona */
function How({ data }: { data: Of<"how"> }) {
  return (
    <Box id={NAV.how!.id} component="section" sx={{ ...sectionSx, scrollMarginTop: 80 }}>
      <Container maxWidth={false} sx={wrap}>
        <Heading title={data.title} subtitle={data.subtitle} />
        <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: `repeat(${Math.min(Math.max(data.steps.length, 1), 4)}, 1fr)` } }}>
          {data.steps.map((s, i) => (
            <Stack key={i} gap={1.5} sx={{ p: 3, bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: 3, position: "relative" }}>
              <Typography sx={{ fontFamily: "var(--font-roboto-mono), monospace", fontWeight: 500, fontSize: 34, color: "secondary.main", lineHeight: 1, WebkitTextStroke: "0.5px rgba(13,14,19,.25)" }}>
                {String(i + 1).padStart(2, "0")}
              </Typography>
              <Typography variant="h4" component="h3">{s.title}</Typography>
              {s.description && <Typography variant="body2" color="text.secondary">{s.description}</Typography>}
            </Stack>
          ))}
        </Box>
      </Container>
    </Box>
  );
}

/* --------------------------------------------------------------- Cobertura */
function Coverage({ data }: { data: Of<"coverage"> }) {
  return (
    <Box id={NAV.coverage!.id} component="section" sx={{ ...sectionSx, bgcolor: "background.subtle", scrollMarginTop: 80 }}>
      <Container maxWidth={false} sx={wrap}>
        <Heading title={data.title} subtitle={data.subtitle} />
        <Box sx={{ display: "grid", gap: 4, gridTemplateColumns: data.image ? { xs: "1fr", md: "1fr 1fr" } : "1fr", alignItems: "center" }}>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: data.image ? "repeat(2, 1fr)" : "repeat(3, 1fr)" } }}>
            {data.zones.map((z, i) => (
              <Stack key={i} direction="row" gap={1.5} alignItems="flex-start" sx={{ p: 2, bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: 2 }}>
                <PlaceOutlined sx={{ color: "secondary.main", bgcolor: "primary.main", borderRadius: "50%", p: 0.75, fontSize: 34 }} />
                <Box><Typography sx={{ fontWeight: 700 }}>{z.name}</Typography>{z.detail && <Typography variant="body2" color="text.secondary">{z.detail}</Typography>}</Box>
              </Stack>
            ))}
          </Box>
          {data.image && <Box component="img" src={data.image} srcSet={data.image_srcset} sizes="(max-width: 900px) 100vw, 480px" alt={data.title} loading="lazy" sx={{ width: "100%", borderRadius: 3, objectFit: "cover", maxHeight: 460 }} />}
        </Box>
      </Container>
    </Box>
  );
}

/* ---------------------------------------------------------------- Contacto */
function ContactItem({ icon, label, value, href }: { icon: ReactNode; label: string; value: string; href?: string }) {
  return (
    <Stack direction="row" gap={2} alignItems="center" component={href ? "a" : "div"} {...(href ? { href } : {})}
      sx={{ p: 2, borderRadius: 2, textDecoration: "none", color: "inherit", border: "1px solid rgba(255,255,255,.14)", bgcolor: "rgba(255,255,255,.05)", transition: "border-color .2s", "&:hover": href ? { borderColor: "primary.main" } : undefined }}>
      <Box sx={{ color: "primary.main", display: "grid" }}>{icon}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="caption" sx={{ color: "text.secondary", textTransform: "uppercase", letterSpacing: "0.08em" }}>{label}</Typography>
        <Typography sx={{ fontWeight: 600, wordBreak: "break-word" }}>{value}</Typography>
      </Box>
    </Stack>
  );
}

function Contact({ data, store }: { data: Of<"contact">; store: StoreConfig }) {
  const { phone, whatsapp, email, address } = store.contact;
  const wa = whatsapp.replace(/\D/g, "");
  return (
    <DarkSurface theme={store.theme} component="div" sx={{ ...sectionSx, scrollMarginTop: 80 }}>
      <Box id={NAV.contact!.id} component="section" sx={{ scrollMarginTop: 80 }}>
        <Container maxWidth={false} sx={{ ...wrap }}>
          <Box sx={{ display: "grid", gap: { xs: 4, md: 8 }, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, alignItems: "center" }}>
            <Box>
              <Heading title={data.title} subtitle={data.subtitle} center={false} />
              {data.hours && <Typography sx={{ whiteSpace: "pre-line", color: "text.secondary" }}>{data.hours}</Typography>}
              {wa && (
                <Button href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" variant="contained" size="large" startIcon={<WhatsApp />} sx={{ mt: 3 }}>
                  Escribir por WhatsApp
                </Button>
              )}
            </Box>
            <Stack gap={1.5}>
              {phone && <ContactItem icon={<PhoneOutlined />} label="Teléfono" value={phone} href={`tel:${phone.replace(/\s/g, "")}`} />}
              {email && <ContactItem icon={<EmailOutlined />} label="Correo" value={email} href={`mailto:${email}`} />}
              {address && <ContactItem icon={<PlaceOutlined />} label="Dirección" value={address} />}
              {!phone && !email && !address && !wa && <StaffNotice>Agrega los datos de contacto en Configuración &gt; Información de la tienda.</StaffNotice>}
            </Stack>
          </Box>
        </Container>
      </Box>
    </DarkSurface>
  );
}

/* ---------------------------------------------------------- Llamado final */
function Cta({ data }: { data: Of<"cta"> }) {
  return (
    <Box component="section" sx={{ py: { xs: 6, md: 8 }, bgcolor: "secondary.main", color: "primary.main" }}>
      <Container maxWidth={false} sx={{ ...wrap, display: "flex", flexDirection: { xs: "column", md: "row" }, alignItems: { md: "center" }, justifyContent: "space-between", gap: 3 }}>
        <Box>
          <Typography variant="h2" sx={{ fontSize: { xs: "1.6rem", md: "2.2rem" }, color: "inherit" }}>{data.title}</Typography>
          {data.text && <Typography sx={{ mt: 1, color: "inherit", opacity: 0.85, fontSize: 18 }}>{data.text}</Typography>}
        </Box>
        {data.button_label && data.button_link && (
          <Button href={data.button_link} size="large" variant="contained" endIcon={<ArrowForwardRounded />}
            sx={{ bgcolor: "primary.main", color: "secondary.main", "&:hover": { bgcolor: "primary.dark" }, flex: "0 0 auto" }}>
            {data.button_label}
          </Button>
        )}
      </Container>
    </Box>
  );
}

export function LandingSections({ sections, store }: { sections: LandingSection[]; store: StoreConfig }) {
  return (
    <>
      {sections.map((s) => {
        switch (s.key) {
          case "hero": return <Hero key={s.key} data={s.data} store={store} />;
          case "lines": return s.data.items.length ? <Lines key={s.key} data={s.data} /> : null;
          case "differentials": return s.data.items.length ? <Differentials key={s.key} data={s.data} /> : null;
          case "video": return <VideoSection key={s.key} data={s.data} store={store} />;
          case "how": return s.data.steps.length ? <How key={s.key} data={s.data} /> : null;
          case "coverage": return s.data.zones.length || s.data.image ? <Coverage key={s.key} data={s.data} /> : null;
          case "contact": return <Contact key={s.key} data={s.data} store={store} />;
          case "cta": return <Cta key={s.key} data={s.data} />;
        }
      })}
    </>
  );
}
