"use client";

import Pagination from "@mui/material/Pagination";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function ListingPagination({ pages, page }: { pages: number; page: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  if (pages <= 1) return null;
  return (
    <Pagination
      count={pages}
      page={page}
      color="primary"
      onChange={(_, p) => {
        const q = new URLSearchParams(params.toString());
        if (p === 1) q.delete("page");
        else q.set("page", String(p));
        const qs = q.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
      sx={{ display: "flex", justifyContent: "center", mt: 5 }}
    />
  );
}
