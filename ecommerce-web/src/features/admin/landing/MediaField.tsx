"use client";

import DeleteOutline from "@mui/icons-material/DeleteOutline";
import UploadFileOutlined from "@mui/icons-material/UploadFileOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import { landingApi } from "./api";
import type { MediaValue, SchemaField } from "./types";

/** Imagen o video: se sube el archivo al elegirlo (queda guardado en el servidor) o, en video, se pega un enlace. */
export function MediaField({ field, value, onChange }: { field: SchemaField; value: MediaValue | null; onChange: (v: MediaValue | null) => void }) {
  const isVideo = field.type === "video";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isFile = !!value?.asset;
  const isLink = !!value && !value.asset && !!value.url;

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const up = await landingApi.upload(file);
      onChange({ asset: up.id, url: up.url });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap={1.25}>
      <Typography variant="subtitle2">{field.label}</Typography>
      {isFile && (
        <Box sx={{ maxWidth: 360, borderRadius: 2, overflow: "hidden", border: 1, borderColor: "divider", bgcolor: "background.subtle" }}>
          {isVideo
            ? <Box component="video" src={value!.url} controls preload="metadata" sx={{ width: "100%", display: "block" }} />
            : <Box component="img" src={value!.url} alt="" sx={{ width: "100%", display: "block", maxHeight: 220, objectFit: "contain" }} />}
        </Box>
      )}
      {isLink && <Typography variant="body2" color="text.secondary">Enlace: {value!.url}</Typography>}
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button component="label" size="small" variant="outlined" color="inherit" startIcon={<UploadFileOutlined />} disabled={busy}>
          {isFile ? (isVideo ? "Cambiar video" : "Cambiar imagen") : isVideo ? "Subir video" : "Subir imagen"}
          <input hidden type="file" accept={isVideo ? "video/mp4,video/webm" : "image/png,image/jpeg,image/webp,image/gif"}
            onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        </Button>
        {value && <Button size="small" color="inherit" startIcon={<DeleteOutline />} onClick={() => onChange(null)}>Quitar</Button>}
      </Stack>
      {isVideo && !isFile && (
        <TextField size="small" label="o pega un enlace de YouTube o Vimeo" value={isLink ? value!.url : ""} placeholder="https://www.youtube.com/watch?v=…"
          onChange={(e) => onChange(e.target.value.trim() ? { url: e.target.value } : null)} />
      )}
      {busy && <LinearProgress />}
      {error && <Typography variant="caption" color="error">{error}</Typography>}
      <Typography variant="caption" color="text.secondary">
        {field.help || (isVideo ? "MP4 o WebM, máx. 50 MB." : "JPG, PNG, WebP o GIF, máx. 5 MB.")}
      </Typography>
    </Stack>
  );
}
