import EmailOutlined from "@mui/icons-material/EmailOutlined";
import Facebook from "@mui/icons-material/Facebook";
import Instagram from "@mui/icons-material/Instagram";
import PhoneOutlined from "@mui/icons-material/PhoneOutlined";
import PlaceOutlined from "@mui/icons-material/PlaceOutlined";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import type { Category } from "@/features/catalog/types";
import type { StoreConfig } from "@/shared/config/store-config";
import { DarkSurface } from "@/shared/theme/DarkSurface";
import { tokens } from "@/shared/theme/tokens";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap={1}>
      <Typography variant="h5" component="h2">{title}</Typography>
      {children}
    </Stack>
  );
}

function Line({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <Stack direction="row" gap={1} alignItems="flex-start" sx={{ color: "text.secondary", fontSize: 14 }}>
      {icon}
      <span>{children}</span>
    </Stack>
  );
}

export function Footer({ store, categories }: { store: StoreConfig; categories: Category[] }) {
  const { contact, social } = store;
  const hasContact = contact.phone || contact.email || contact.address;
  const socials = [
    { url: social.facebook, label: "Facebook", icon: <Facebook /> },
    { url: social.instagram, label: "Instagram", icon: <Instagram /> },
  ].filter((s) => s.url);

  const dark = store.theme.headerStyle === "dark";
  const logo = dark && store.logo_dark ? store.logo_dark : store.logo;
  const wordmark = !!(dark && store.logo_dark);

  const content = (
      <Container maxWidth={false} sx={{ maxWidth: `${tokens.containerMaxWidth}px !important`, py: 6 }}>
        <Box sx={{ display: "grid", gap: 4, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "1.5fr 1fr 1fr 1fr" } }}>
          <Stack gap={1.5}>
            {logo && <Box component="img" src={logo} alt={store.name} sx={{ height: wordmark ? 56 : 44, maxWidth: wordmark ? 260 : 160, objectFit: "contain", alignSelf: "flex-start" }} />}
            {!wordmark && <Typography variant="h3" component="p">{store.name}</Typography>}
            {(store.description || store.slogan) && (
              <Typography color="text.secondary" sx={{ fontSize: 14, maxWidth: 360 }}>
                {store.description || store.slogan}
              </Typography>
            )}
            {socials.length > 0 && (
              <Stack direction="row" gap={0.5}>
                {socials.map((s) => (
                  <IconButton key={s.label} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label}>
                    {s.icon}
                  </IconButton>
                ))}
              </Stack>
            )}
          </Stack>

          {categories.length > 0 && (
            <Column title="Categorías">
              {categories.slice(0, 6).map((c) => (
                <Link key={c.id} href={`/categoria/${c.slug}`} color="text.secondary" sx={{ fontSize: 14 }}>
                  {c.name}
                </Link>
              ))}
            </Column>
          )}

          <Column title="Mi cuenta">
            <Link href="/ingresar" color="text.secondary" sx={{ fontSize: 14 }}>Iniciar sesión</Link>
            <Link href="/registro" color="text.secondary" sx={{ fontSize: 14 }}>Crear cuenta</Link>
            <Link href="/cuenta/pedidos" color="text.secondary" sx={{ fontSize: 14 }}>Mis pedidos</Link>
            <Link href="/carrito" color="text.secondary" sx={{ fontSize: 14 }}>Carrito</Link>
          </Column>

          {hasContact && (
            <Column title="Contacto">
              {contact.phone && <Line icon={<PhoneOutlined fontSize="small" />}>{contact.phone}</Line>}
              {contact.email && <Line icon={<EmailOutlined fontSize="small" />}>{contact.email}</Line>}
              {contact.address && <Line icon={<PlaceOutlined fontSize="small" />}>{contact.address}</Line>}
            </Column>
          )}
        </Box>
        <Divider sx={{ my: 4 }} />
        <Typography variant="body2" color="text.secondary">
          © {new Date().getFullYear()} {store.name}. Todos los derechos reservados.
        </Typography>
        <Stack direction="row" gap={2.5} flexWrap="wrap" sx={{ mt: 1 }}>
          <Link href="/aviso-de-privacidad" color="text.secondary" sx={{ fontSize: 14 }}>Aviso de privacidad</Link>
          <Link href="/terminos-y-condiciones" color="text.secondary" sx={{ fontSize: 14 }}>Términos y condiciones</Link>
        </Stack>
      </Container>
  );

  if (dark) {
    return (
      <DarkSurface theme={store.theme} component="footer" sx={{ borderTop: 3, borderColor: "primary.main", mt: 8 }}>
        {content}
      </DarkSurface>
    );
  }
  return (
    <Box component="footer" sx={{ bgcolor: "background.subtle", borderTop: 1, borderColor: "divider", mt: 8 }}>
      {content}
    </Box>
  );
}
