import Box from "@mui/material/Box";
import AppBar from "@mui/material/AppBar";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { AccountMenu } from "@/features/auth/components/AccountMenu";
import { CartButton } from "@/features/cart/CartButton";
import type { Category } from "@/features/catalog/types";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { HomeButton } from "@/features/landing/HomeButton";
import type { StoreConfig } from "@/shared/config/store-config";
import { formatMoney } from "@/shared/lib/money";
import { DarkSurface } from "@/shared/theme/DarkSurface";
import { tokens } from "@/shared/theme/tokens";
import { MobileMenu } from "./MobileMenu";
import { SearchBox } from "./SearchBox";

const container = { maxWidth: `${tokens.containerMaxWidth}px !important` };

function TopBar({ store, dark }: { store: StoreConfig; dark?: boolean }) {
  const freeFrom = Number(store.checkout.freeShippingFrom ?? 0);
  const message =
    store.modules.delivery && freeFrom > 0
      ? `Envío GRATIS en compras desde ${formatMoney(freeFrom, store.currency)}`
      : store.slogan;
  if (!message && !store.contact.phone) return null;
  return (
    // En marca oscura: franja del color principal (índigo) con letra del acento (oro).
    <Box sx={dark ? { bgcolor: "secondary.main", color: "primary.main", fontSize: 13, fontWeight: 600 } : { bgcolor: "text.primary", color: "background.default", fontSize: 13 }}>
      <Container maxWidth={false} sx={{ ...container, display: "flex", justifyContent: "space-between", py: 0.75, gap: 2 }}>
        <span>{message}</span>
        {store.contact.phone && (
          <Box component="a" href={`tel:${store.contact.phone.replace(/\s/g, "")}`} sx={{ color: "inherit", textDecoration: "none", display: { xs: "none", sm: "inline" } }}>
            {store.contact.phone}
          </Box>
        )}
      </Container>
    </Box>
  );
}

function Brand({ store, dark }: { store: StoreConfig; dark?: boolean }) {
  // El logo horizontal para fondo oscuro ya trae el nombre: no se repite en texto.
  const logo = dark && store.logo_dark ? store.logo_dark : store.logo;
  const wordmark = !!(dark && store.logo_dark);
  return (
    <Box component="a" href="/tienda" aria-label={`${store.name}, inicio`} sx={{ display: "flex", alignItems: "center", gap: 1, textDecoration: "none", color: "inherit", minWidth: 0 }}>
      {logo && <Box component="img" src={logo} alt={wordmark ? store.name : ""} sx={{ height: wordmark ? { xs: 34, md: 44 } : 40, maxWidth: wordmark ? { xs: 170, md: 220 } : 120, objectFit: "contain" }} />}
      {!wordmark && (
        <Typography variant="h3" noWrap sx={{ fontWeight: 800, display: logo ? { xs: "none", sm: "block" } : "block" }}>
          {store.name}
        </Typography>
      )}
    </Box>
  );
}

function CategoryBar({ categories }: { categories: Category[] }) {
  if (!categories.length) return null;
  return (
    <Box sx={{ display: { xs: "none", md: "flex" }, gap: 0.5, overflowX: "auto", pb: 1, scrollbarWidth: "none" }}>
      {categories.map((c) => (
        <Button key={c.id} href={`/categoria/${c.slug}`} color="inherit" size="small" sx={{ whiteSpace: "nowrap", color: "text.secondary", fontWeight: 600 }}>
          {c.name}
        </Button>
      ))}
    </Box>
  );
}

export function Header({ store, categories }: { store: StoreConfig; categories: Category[] }) {
  const dark = store.theme.headerStyle === "dark";
  const bar = (
    <AppBar position={dark ? "static" : "sticky"}>
      <Container maxWidth={false} sx={container}>
        <Toolbar disableGutters sx={{ gap: 2, minHeight: { xs: 60, md: 72 } }}>
          <MobileMenu storeName={store.name} categories={categories} />
          <Brand store={store} dark={dark} />
          <Box sx={{ flex: 1, maxWidth: 640, mx: "auto", display: { xs: "none", md: "block" } }}>
            <SearchBox />
          </Box>
          <Box sx={{ ml: "auto", display: "flex", alignItems: "center", gap: 0.5 }}>
            <HomeButton />
            <NotificationBell />
            <CartButton />
            <AccountMenu />
          </Box>
        </Toolbar>
        <Box sx={{ display: { md: "none" }, pb: 1.5 }}>
          <SearchBox />
        </Box>
        <CategoryBar categories={categories} />
      </Container>
    </AppBar>
  );
  if (!dark) {
    return (
      <>
        <TopBar store={store} />
        {bar}
      </>
    );
  }
  // El sticky va en el contenedor (el AppBar queda dentro de un div y no puede pegarse solo).
  return (
    <>
      <DarkSurface theme={store.theme}><TopBar store={store} dark /></DarkSurface>
      <DarkSurface theme={store.theme} sx={{ position: "sticky", top: 0, zIndex: 1100 }}>{bar}</DarkSurface>
    </>
  );
}
