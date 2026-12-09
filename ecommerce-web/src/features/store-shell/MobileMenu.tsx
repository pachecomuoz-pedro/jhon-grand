"use client";

import CloseIcon from "@mui/icons-material/Close";
import MenuIcon from "@mui/icons-material/Menu";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import type { Category } from "@/features/catalog/types";

export function MobileMenu({ storeName, categories }: { storeName: string; categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <IconButton onClick={() => setOpen(true)} aria-label="Abrir menú" edge="start" sx={{ display: { md: "none" } }}>
        <MenuIcon />
      </IconButton>
      <Drawer open={open} onClose={close} slotProps={{ paper: { sx: { width: 300 } } }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 2 }}>
          <Typography variant="h4">{storeName}</Typography>
          <IconButton onClick={close} aria-label="Cerrar menú"><CloseIcon /></IconButton>
        </Box>
        <Divider />
        <List>
          <ListItemButton href="/tienda" onClick={close}><ListItemText primary="Inicio" /></ListItemButton>
          {categories.map((c) => (
            <ListItemButton key={c.id} href={`/categoria/${c.slug}`} onClick={close}>
              <ListItemText primary={c.name} />
            </ListItemButton>
          ))}
        </List>
      </Drawer>
    </>
  );
}
