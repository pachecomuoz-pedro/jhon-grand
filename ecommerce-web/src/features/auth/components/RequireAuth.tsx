"use client";

import Skeleton from "@mui/material/Skeleton";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "../AuthProvider";

/** Muestra el contenido solo a clientes con sesión; los demás van a /ingresar y regresan aquí. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "anonymous") router.replace(`/ingresar?next=${encodeURIComponent(pathname)}`);
  }, [status, pathname, router]);

  if (status !== "authenticated") return <Skeleton variant="rounded" height={320} />;
  return <>{children}</>;
}
