"use client";

import ChevronLeft from "@mui/icons-material/ChevronLeft";
import ChevronRight from "@mui/icons-material/ChevronRight";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import type { Banner } from "@/shared/config/store-config";

export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = banners.length;

  useEffect(() => {
    if (total < 2 || paused) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % total), 6000);
    return () => clearInterval(t);
  }, [total, paused]);

  if (!total) return null;
  const go = (d: number) => setIndex((i) => (i + d + total) % total);

  return (
    <Box
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      sx={{ position: "relative", overflow: "hidden", borderRadius: 4, bgcolor: "background.subtle", aspectRatio: { xs: "16 / 9", md: "3 / 1" } }}
    >
      {banners.map((b, i) => (
        <Box key={b.id} aria-hidden={i !== index} sx={{ position: "absolute", inset: 0, opacity: i === index ? 1 : 0, transition: "opacity .6s", pointerEvents: i === index ? "auto" : "none" }}>
          <picture>
            {b.mobile_image && <source media="(max-width: 599px)" srcSet={b.mobile_image} />}
            <Box component="img" src={b.image} alt={b.title} sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          </picture>
          {(b.title || b.subtitle || b.button_text) && (
            <Box sx={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 1, p: { xs: 2.5, md: 6 }, color: "#fff", background: "linear-gradient(90deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,0) 65%)" }}>
              {b.title && <Typography variant="h2" sx={{ maxWidth: 480, color: "inherit" }}>{b.title}</Typography>}
              {b.subtitle && <Typography sx={{ maxWidth: 420, display: { xs: "none", sm: "block" } }}>{b.subtitle}</Typography>}
              {b.link_url && b.button_text && (
                <Button href={b.link_url} variant="contained" size="large" sx={{ alignSelf: "flex-start", mt: 1 }}>{b.button_text}</Button>
              )}
            </Box>
          )}
        </Box>
      ))}
      {total > 1 && (
        <>
          <IconButton onClick={() => go(-1)} aria-label="Anterior" sx={{ position: "absolute", left: 8, top: "50%", mt: -2.5, bgcolor: "background.paper", "&:hover": { bgcolor: "background.paper" }, display: { xs: "none", md: "inline-flex" } }}><ChevronLeft /></IconButton>
          <IconButton onClick={() => go(1)} aria-label="Siguiente" sx={{ position: "absolute", right: 8, top: "50%", mt: -2.5, bgcolor: "background.paper", "&:hover": { bgcolor: "background.paper" }, display: { xs: "none", md: "inline-flex" } }}><ChevronRight /></IconButton>
          <Box sx={{ position: "absolute", bottom: 10, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 0.75 }}>
            {banners.map((b, i) => (
              <Box key={b.id} component="button" onClick={() => setIndex(i)} aria-label={`Banner ${i + 1}`} sx={{ width: i === index ? 22 : 8, height: 8, p: 0, border: 0, borderRadius: 4, cursor: "pointer", bgcolor: i === index ? "primary.main" : "rgba(255,255,255,.8)", transition: "width .2s" }} />
            ))}
          </Box>
        </>
      )}
    </Box>
  );
}
