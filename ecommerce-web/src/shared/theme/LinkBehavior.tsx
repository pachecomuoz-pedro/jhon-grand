"use client";

import NextLink from "next/link";
import { forwardRef, type ComponentProps } from "react";

/** Hace que <Button href="/x"> y <Link href="/x"> naveguen con el router de Next (sin recargar). */
export const LinkBehavior = forwardRef<HTMLAnchorElement, ComponentProps<typeof NextLink>>(
  function LinkBehavior(props, ref) {
    return <NextLink ref={ref} {...props} />;
  },
);
