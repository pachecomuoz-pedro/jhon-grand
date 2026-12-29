"use client";

import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import HowToRegOutlined from "@mui/icons-material/HowToRegOutlined";
import GavelOutlined from "@mui/icons-material/GavelOutlined";
import EventAvailableOutlined from "@mui/icons-material/EventAvailableOutlined";
import CreditCardOutlined from "@mui/icons-material/CreditCardOutlined";
import CategoryOutlined from "@mui/icons-material/CategoryOutlined";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import LocalOfferOutlined from "@mui/icons-material/LocalOfferOutlined";
import WarehouseOutlined from "@mui/icons-material/WarehouseOutlined";
import NotificationsOutlined from "@mui/icons-material/NotificationsOutlined";
import PeopleAltOutlined from "@mui/icons-material/PeopleAltOutlined";
import GroupOutlined from "@mui/icons-material/GroupOutlined";
import DashboardOutlined from "@mui/icons-material/DashboardOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import LogoutOutlined from "@mui/icons-material/LogoutOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import WebOutlined from "@mui/icons-material/WebOutlined";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import StorefrontOutlined from "@mui/icons-material/StorefrontOutlined";
import AppBar from "@mui/material/AppBar";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import { DarkSurface } from "@/shared/theme/DarkSurface";
import type { ThemeConfig } from "@/shared/config/store-config";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { can, type Section } from "./permissions";

const DRAWER = 252;

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  section?: Section; // sin sección = visible para todo el personal
}

// Cada paso del panel agrega sus entradas aquí.
const NAV: NavItem[] = [
  { href: "/admin", label: "Inicio", icon: <DashboardOutlined /> },
  { href: "/admin/pedidos", label: "Pedidos", icon: <ReceiptLongOutlined />, section: "orders" },
  { href: "/admin/pagos", label: "Pagos", icon: <CreditCardOutlined />, section: "payments" },
  { href: "/admin/creditos", label: "Créditos", icon: <EventAvailableOutlined />, section: "credits" },
  { href: "/admin/catalogo/productos", label: "Productos", icon: <Inventory2Outlined />, section: "catalog" },
  { href: "/admin/catalogo/categorias", label: "Categorías", icon: <CategoryOutlined />, section: "catalog" },
  { href: "/admin/clientes", label: "Clientes", icon: <PeopleAltOutlined />, section: "customers" },
  { href: "/admin/solicitudes", label: "Solicitudes", icon: <HowToRegOutlined />, section: "applications" },
  { href: "/admin/inventario", label: "Inventario", icon: <WarehouseOutlined />, section: "inventory" },
  { href: "/admin/promociones", label: "Promociones", icon: <LocalOfferOutlined />, section: "promotions" },
  { href: "/admin/notificaciones", label: "Notificaciones", icon: <NotificationsOutlined />, section: "notifications" },
  { href: "/admin/pagina-inicio", label: "Página de inicio", icon: <WebOutlined />, section: "settings" },
  { href: "/admin/textos-legales", label: "Textos legales", icon: <GavelOutlined />, section: "settings" },
  { href: "/admin/equipo", label: "Equipo", icon: <GroupOutlined />, section: "settings" },
  { href: "/admin/configuracion", label: "Configuración", icon: <SettingsOutlined />, section: "settings" },
];

export function AdminShell({ store, children }: { store: { name: string; logo: string | null; logoDark?: string | null; theme?: ThemeConfig }; children: ReactNode }) {
  const { user, status, isStaff, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (status === "anonymous") router.replace(`/ingresar?next=${encodeURIComponent(pathname)}`);
  }, [status, pathname, router]);

  if (status !== "authenticated") return <Container sx={{ py: 6 }}><Skeleton variant="rounded" height={320} /></Container>;

  if (!isStaff) {
    return (
      <Container maxWidth="sm" sx={{ py: 12, textAlign: "center" }}>
        <AdminPanelSettingsOutlined sx={{ fontSize: 64, color: "text.disabled" }} />
        <Typography variant="h2" sx={{ mt: 2 }}>Sin acceso al panel</Typography>
        <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>Tu cuenta no tiene permisos de administración.</Typography>
        <Button href="/tienda" variant="contained">Ir a la tienda</Button>
      </Container>
    );
  }

  const items = NAV.filter((i) => !i.section || can(user, i.section));
  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  const title = items.find((i) => isActive(i.href))?.label ?? (pathname.startsWith("/admin/catalogo/productos") ? "Productos" : pathname.startsWith("/admin/avisos") ? "Mis avisos" : "Panel");

  const dark = store.theme?.headerStyle === "dark" && !!store.theme;
  const sidebarLogo = dark && store.logoDark ? store.logoDark : store.logo;
  const drawerBody = (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column", bgcolor: dark ? "background.default" : undefined }}>
      <Box sx={{ p: 2.5, display: "flex", flexDirection: dark && store.logoDark ? "column" : "row", alignItems: dark && store.logoDark ? "flex-start" : "center", gap: dark && store.logoDark ? 0.75 : 1.5 }}>
        {sidebarLogo && <Box component="img" src={sidebarLogo} alt="" sx={{ height: 36, maxWidth: dark && store.logoDark ? 190 : 80, objectFit: "contain" }} />}
        <Box sx={{ minWidth: 0 }}>
          {!(dark && store.logoDark) && <Typography variant="h4" noWrap>{store.name}</Typography>}
          <Typography variant="caption" color="text.secondary">Panel de administración</Typography>
        </Box>
      </Box>
      <Divider />
      <List sx={{ p: 1.5, flex: 1 }}>
        {items.map((i) => (
          <ListItemButton key={i.href} href={i.href} selected={isActive(i.href)} onClick={() => setMobileOpen(false)} sx={{ borderRadius: 2, mb: 0.5 }}>
            <ListItemIcon sx={{ minWidth: 40 }}>{i.icon}</ListItemIcon>
            <ListItemText primary={i.label} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
          </ListItemButton>
        ))}
      </List>
      <Divider />
      <List sx={{ p: 1.5 }}>
        <ListItemButton href="/tienda" sx={{ borderRadius: 2 }}>
          <ListItemIcon sx={{ minWidth: 40 }}><StorefrontOutlined /></ListItemIcon>
          <ListItemText primary="Ver tienda" />
        </ListItemButton>
      </List>
    </Box>
  );
  const drawer = dark && store.theme ? <DarkSurface theme={store.theme} sx={{ height: "100%" }}>{drawerBody}</DarkSurface> : drawerBody;

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.subtle" }}>
      <AppBar position="fixed" sx={{ width: { md: `calc(100% - ${DRAWER}px)` }, ml: { md: `${DRAWER}px` } }}>
        <Toolbar>
          <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Abrir menú" sx={{ mr: 1, display: { md: "none" } }}><MenuIcon /></IconButton>
          <Typography variant="h3" sx={{ flex: 1 }}>{title}</Typography>
          <NotificationBell allHref="/admin/avisos" />
          <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Mi cuenta" sx={{ p: 0.5 }}>
            <Avatar sx={{ width: 36, height: 36, bgcolor: "primary.main", color: "primary.contrastText", fontWeight: 700 }}>
              {(user?.first_name || user?.email || "?").charAt(0).toUpperCase()}
            </Avatar>
          </IconButton>
          <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { minWidth: 220, mt: 1 } } }}>
            <Box sx={{ px: 2, py: 1 }}>
              <Typography sx={{ fontWeight: 700 }} noWrap>{user?.first_name || "Cuenta"}</Typography>
              <Typography variant="body2" color="text.secondary" noWrap>{user?.email}</Typography>
              <Typography variant="caption" color="text.secondary">{user?.roles.join(", ")}</Typography>
            </Box>
            <Divider />
            <MenuItem onClick={() => { setAnchor(null); router.push("/tienda"); }}>
              <ListItemIcon><StorefrontOutlined fontSize="small" /></ListItemIcon>Ver tienda
            </MenuItem>
            <MenuItem onClick={async () => { setAnchor(null); await logout(); router.replace("/ingresar"); }}>
              <ListItemIcon><LogoutOutlined fontSize="small" /></ListItemIcon>Cerrar sesión
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: DRAWER }, flexShrink: { md: 0 } }}>
        <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }} sx={{ display: { xs: "block", md: "none" }, "& .MuiDrawer-paper": { width: DRAWER } }}>
          {drawer}
        </Drawer>
        <Drawer variant="permanent" open sx={{ display: { xs: "none", md: "block" }, "& .MuiDrawer-paper": { width: DRAWER, borderRight: 1, borderColor: "divider" } }}>
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flex: 1, minWidth: 0, p: { xs: 2, md: 4 } }}>
        <Toolbar />
        {children}
      </Box>
    </Box>
  );
}
