import Box from "@mui/material/Box";
import type { LandingVideo } from "./types";

/** Video de la landing: archivo propio (con controles) o incrustado de YouTube/Vimeo. */
export function VideoPlayer({ video, poster, title }: { video: LandingVideo; poster?: string | null; title: string }) {
  return (
    <Box sx={{ position: "relative", width: "100%", aspectRatio: "16 / 9", borderRadius: 3, overflow: "hidden", bgcolor: "#000", boxShadow: "0 16px 48px rgba(0,0,0,.28)" }}>
      {video.provider === "file" ? (
        <Box component="video" src={video.src} poster={poster ?? undefined} controls preload="metadata" playsInline sx={{ width: "100%", height: "100%", objectFit: "contain" }} />
      ) : (
        <Box component="iframe" src={video.src} title={title} loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowFullScreen sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }} />
      )}
    </Box>
  );
}

/** Video de fondo sin sonido y en bucle (solo archivos; los enlaces de YouTube/Vimeo no sirven de fondo). */
export function BackgroundVideo({ src, poster }: { src: string; poster?: string | null }) {
  return (
    <Box component="video" src={src} poster={poster ?? undefined} autoPlay muted loop playsInline preload="metadata" aria-hidden
      sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
  );
}
