"use client";

import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { RequireAuth } from "@/features/auth/components/RequireAuth";

const TABS = [
  { value: "/cuenta/pedidos", label: "Mis pedidos" },
  { value: "/cuenta/notificaciones", label: "Notificaciones" },
  { value: "/cuenta/direcciones", label: "Direcciones" },
  { value: "/cuenta/tarjetas", label: "Tarjetas" },
  { value: "/cuenta", label: "Perfil y seguridad" },
];

function Content({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const current = TABS.find((t) => t.value !== "/cuenta" && pathname.startsWith(t.value))?.value ?? "/cuenta";
  return (
    <>
      <Typography variant="h1" sx={{ fontSize: { xs: "1.75rem", md: "2.25rem" } }}>
        Hola{user?.first_name ? `, ${user.first_name}` : ""}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>Administra tus pedidos, direcciones y datos.</Typography>
      <Tabs value={current} variant="scrollable" scrollButtons="auto" sx={{ mb: 3, borderBottom: 1, borderColor: "divider" }}>
        {TABS.map((t) => <Tab key={t.value} value={t.value} label={t.label} href={t.value} />)}
      </Tabs>
      <Box>{children}</Box>
    </>
  );
}

/** Marco de «Mi cuenta»: exige sesión y muestra las pestañas. */
export function AccountShell({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <Content>{children}</Content>
    </RequireAuth>
  );
}
