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
import type { StoreConfig } from "@/shared/config/store-config";
import { formatMoney } from "@/shared/lib/money";
import { tokens } from "@/shared/theme/tokens";
import { MobileMenu } from "./MobileMenu";
import { SearchBox } from "./SearchBox";

const container = { maxWidth: `${tokens.containerMaxWidth}px !important` };

function TopBar({ store }: { store: StoreConfig }) {
  const freeFrom = Number(store.checkout.freeShippingFrom ?? 0);
  const message =
    store.modules.delivery && freeFrom > 0
      ? `Envío GRATIS en compras desde ${formatMoney(freeFrom, store.currency)}`
      : store.slogan;
  if (!message && !store.contact.phone) return null;
  return (
    <Box sx={{ bgcolor: "text.primary", color: "background.default", fontSize: 13 }}>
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

function Brand({ store }: { store: StoreConfig }) {
  return (
    <Box component="a" href="/" aria-label={`${store.name}, inicio`} sx={{ display: "flex", alignItems: "center", gap: 1, textDecoration: "none", color: "inherit", minWidth: 0 }}>
      {store.logo && <Box component="img" src={store.logo} alt="" sx={{ height: 40, maxWidth: 120, objectFit: "contain" }} />}
      <Typography variant="h3" noWrap sx={{ fontWeight: 800, display: store.logo ? { xs: "none", sm: "block" } : "block" }}>
        {store.name}
      </Typography>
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
  return (
    <>
      <TopBar store={store} />
      <AppBar position="sticky">
        <Container maxWidth={false} sx={container}>
          <Toolbar disableGutters sx={{ gap: 2, minHeight: { xs: 60, md: 72 } }}>
            <MobileMenu storeName={store.name} categories={categories} />
            <Brand store={store} />
            <Box sx={{ flex: 1, maxWidth: 640, mx: "auto", display: { xs: "none", md: "block" } }}>
              <SearchBox />
            </Box>
            <Box sx={{ ml: "auto", display: "flex", alignItems: "center", gap: 0.5 }}>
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
    </>
  );
}
