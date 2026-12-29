"use client";

import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { isStaff } from "@/features/auth/types";

/** Avisos internos de configuración: solo los ve el personal con sesión; los visitantes ni siquiera los reciben en el HTML. */
export function StaffNotice({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!isStaff(user)) return null;
  return <Typography color="text.secondary">{children}</Typography>;
}
