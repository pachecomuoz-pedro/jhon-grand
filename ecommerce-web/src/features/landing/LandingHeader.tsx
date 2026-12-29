import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import type { StoreConfig } from "@/shared/config/store-config";
import { DarkSurface } from "@/shared/theme/DarkSurface";
import { tokens } from "@/shared/theme/tokens";
import { LandingMobileNav } from "./LandingMobileNav";
import { NAV, type LandingSection } from "./types";

/** Encabezado de la landing: logo, enlaces a las secciones visibles y botón a la tienda. */
export function LandingHeader({ store, sections }: { store: StoreConfig; sections: LandingSection[] }) {
  const dark = store.theme.headerStyle === "dark";
  const links = sections.flatMap((s) => (NAV[s.key] ? [{ label: NAV[s.key]!.label, href: `#${NAV[s.key]!.id}` }] : []));
  const logo = dark && store.logo_dark ? store.logo_dark : store.logo;
  const wordmark = !!(dark && store.logo_dark);

  const bar = (
    <AppBar position="static" color="default" elevation={0}>
      <Container maxWidth={false} sx={{ maxWidth: `${tokens.containerMaxWidth}px !important` }}>
        <Toolbar disableGutters sx={{ minHeight: { xs: 64, md: 76 }, gap: 2 }}>
          <Box component="a" href="/" aria-label={`${store.name}, inicio`} sx={{ display: "flex", alignItems: "center", gap: 1, color: "inherit", textDecoration: "none", mr: "auto" }}>
            {logo && <Box component="img" src={logo} alt={wordmark ? store.name : ""} sx={{ height: wordmark ? { xs: 34, md: 46 } : 40, maxWidth: wordmark ? { xs: 170, md: 230 } : 120, objectFit: "contain" }} />}
            {!wordmark && <Typography variant="h3" component="span" noWrap sx={{ fontWeight: 800 }}>{store.name}</Typography>}
          </Box>
          <Box component="nav" aria-label="Secciones" sx={{ display: { xs: "none", lg: "flex" }, gap: 0.5 }}>
            {links.map((l) => <Button key={l.href} href={l.href} color="inherit" sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>{l.label}</Button>)}
          </Box>
          <Button href="/ingresar" color="inherit" variant="outlined" sx={{ display: { xs: "none", lg: "inline-flex" }, whiteSpace: "nowrap" }}>Iniciar sesión</Button>
          <Button href="/tienda" variant="contained" sx={{ display: { xs: "none", sm: "inline-flex" }, whiteSpace: "nowrap" }}>Ir a la tienda</Button>
          <LandingMobileNav links={links} storeLabel="Ir a la tienda" />
        </Toolbar>
      </Container>
    </AppBar>
  );

  const wrap = (children: ReactNode) => <Box sx={{ position: "sticky", top: 0, zIndex: 1100 }}>{children}</Box>;
  return wrap(dark ? <DarkSurface theme={store.theme}>{bar}</DarkSurface> : bar);
}
