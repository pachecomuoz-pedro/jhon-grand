"use client";

import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import LogoutOutlined from "@mui/icons-material/LogoutOutlined";
import PersonOutline from "@mui/icons-material/PersonOutline";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "../AuthProvider";

export function AccountMenu() {
  const { user, status, isStaff, logout } = useAuth();
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);

  if (status === "loading") return <Skeleton variant="circular" width={40} height={40} />;

  if (!user) {
    return (
      <>
        <Button href="/ingresar" variant="outlined" color="inherit" sx={{ display: { xs: "none", sm: "inline-flex" } }}>
          Iniciar sesión
        </Button>
        <IconButton href="/ingresar" aria-label="Iniciar sesión" sx={{ display: { sm: "none" } }}>
          <PersonOutline />
        </IconButton>
      </>
    );
  }

  const go = (href: string) => {
    close();
    router.push(href);
  };

  return (
    <>
      <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Mi cuenta" sx={{ p: 0.5 }}>
        <Avatar sx={{ width: 36, height: 36, bgcolor: "primary.main", color: "primary.contrastText", fontWeight: 700 }}>
          {(user.first_name || user.email).charAt(0).toUpperCase()}
        </Avatar>
      </IconButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={close} slotProps={{ paper: { sx: { minWidth: 240, mt: 1 } } }}>
        <Box sx={{ px: 2, py: 1 }}>
          <Typography sx={{ fontWeight: 700 }} noWrap>
            {user.first_name || "Mi cuenta"}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {user.email}
          </Typography>
        </Box>
        <Divider />
        <MenuItem onClick={() => go("/cuenta/pedidos")}>
          <ListItemIcon><ReceiptLongOutlined fontSize="small" /></ListItemIcon>Mis pedidos
        </MenuItem>
        <MenuItem onClick={() => go("/cuenta")}>
          <ListItemIcon><PersonOutline fontSize="small" /></ListItemIcon>Mi cuenta
        </MenuItem>
        {isStaff && (
          <MenuItem onClick={() => go("/admin")}>
            <ListItemIcon><AdminPanelSettingsOutlined fontSize="small" /></ListItemIcon>Panel de administración
          </MenuItem>
        )}
        <Divider />
        <MenuItem
          onClick={async () => {
            close();
            await logout();
            router.refresh();
          }}
        >
          <ListItemIcon><LogoutOutlined fontSize="small" /></ListItemIcon>Cerrar sesión
        </MenuItem>
      </Menu>
    </>
  );
}
