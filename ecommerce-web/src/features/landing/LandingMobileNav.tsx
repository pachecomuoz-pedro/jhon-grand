"use client";

import CloseRounded from "@mui/icons-material/CloseRounded";
import MenuRounded from "@mui/icons-material/MenuRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import { useState } from "react";

/** Menú de la landing en celular: cajón lateral con los enlaces y el botón de la tienda. */
export function LandingMobileNav({ links, storeLabel }: { links: { label: string; href: string }[]; storeLabel: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <IconButton aria-label="Abrir menú" onClick={() => setOpen(true)} sx={{ display: { lg: "none" } }}><MenuRounded /></IconButton>
      <Drawer anchor="right" open={open} onClose={close} slotProps={{ paper: { sx: { width: 290, p: 1 } } }}>
        <Box sx={{ display: "flex", justifyContent: "flex-end" }}><IconButton aria-label="Cerrar menú" onClick={close}><CloseRounded /></IconButton></Box>
        <List>
          {links.map((l) => <ListItemButton key={l.href} href={l.href} onClick={close}><ListItemText primary={l.label} /></ListItemButton>)}
          <ListItemButton href="/ingresar" onClick={close}><ListItemText primary="Iniciar sesión" /></ListItemButton>
        </List>
        <Box sx={{ p: 2 }}><Button href="/tienda" variant="contained" fullWidth size="large">{storeLabel}</Button></Box>
      </Drawer>
    </>
  );
}
