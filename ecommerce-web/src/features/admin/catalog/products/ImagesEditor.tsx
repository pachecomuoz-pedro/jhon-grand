"use client";

import AddPhotoAlternateOutlined from "@mui/icons-material/AddPhotoAlternateOutlined";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import StarOutline from "@mui/icons-material/StarOutline";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState } from "react";
import { errorLines } from "@/shared/api/errors";
import { catalogApi } from "../api";
import type { AdminImage } from "../types";
import { newKey } from "./form";

const GRID = { display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(3, 1fr)", md: "repeat(4, 1fr)" } };

function Picker({ onFiles, disabled, label }: { onFiles: (files: File[]) => void; disabled?: boolean; label: string }) {
  return (
    <Button component="label" variant="outlined" color="inherit" startIcon={<AddPhotoAlternateOutlined />} disabled={disabled} sx={{ alignSelf: "flex-start" }}>
      {label}
      <input hidden type="file" accept="image/*" multiple onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
    </Button>
  );
}

// ------------------------------------------------------------------ crear: fotos en espera

export interface StagedImage {
  key: string;
  file: File;
  url: string;
}

/** Al crear un producto aún no existe en el servidor: las fotos se eligen aquí y se suben al guardarlo. */
export function StagedImages({ staged, onChange, disabled }: { staged: StagedImage[]; onChange: (next: StagedImage[]) => void; disabled?: boolean }) {
  const latest = useRef(staged);
  latest.current = staged;
  useEffect(() => () => latest.current.forEach((s) => URL.revokeObjectURL(s.url)), []);

  const add = (files: File[]) =>
    onChange([...staged, ...files.map((file) => ({ key: newKey(), file, url: URL.createObjectURL(file) }))]);
  const remove = (s: StagedImage) => { URL.revokeObjectURL(s.url); onChange(staged.filter((x) => x.key !== s.key)); };
  const makeMain = (s: StagedImage) => onChange([s, ...staged.filter((x) => x.key !== s.key)]);

  return (
    <Stack gap={2}>
      <Picker onFiles={add} disabled={disabled} label="Elegir imágenes" />
      {staged.length > 0 && (
        <Box sx={GRID}>
          {staged.map((s, i) => (
            <Stack key={s.key} gap={0.5}>
              <Box sx={{ position: "relative", aspectRatio: "1 / 1", borderRadius: 3, overflow: "hidden", border: 1, borderColor: "divider", bgcolor: "background.subtle" }}>
                <Box component="img" src={s.url} alt="" sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                {i === 0 && <Chip size="small" color="primary" label="Principal" sx={{ position: "absolute", top: 8, left: 8 }} />}
              </Box>
              <Stack direction="row" justifyContent="space-between">
                {i !== 0 ? <Button size="small" color="inherit" startIcon={<StarOutline />} onClick={() => makeMain(s)}>Principal</Button> : <span />}
                <IconButton size="small" onClick={() => remove(s)} aria-label="Quitar imagen"><DeleteOutline fontSize="small" /></IconButton>
              </Stack>
            </Stack>
          ))}
        </Box>
      )}
      <Typography variant="caption" color="text.secondary">
        La primera es la que se ve en listados. Máximo 5 MB por imagen. Se suben al crear el producto; después podrás asignar una foto a una variante (por ejemplo, a un color).
      </Typography>
    </Stack>
  );
}

// ------------------------------------------------------------------ editar: galería guardada

interface ManagerProps {
  productId: number;
  images: AdminImage[];
  /** Variantes ya guardadas, para asignarles una foto. */
  variants: { id: number; label: string }[];
  onChange: (images: AdminImage[]) => void;
}

const sortImages = (list: AdminImage[]) => [...list].sort((a, b) => a.order - b.order || a.id - b.id);

function ImageCard({ image, isMain, variants, onVariant, onAlt, onMain, onDelete, busy }: {
  image: AdminImage; isMain: boolean; variants: ManagerProps["variants"]; busy: boolean;
  onVariant: (id: number | null) => void; onAlt: (text: string) => void; onMain: () => void; onDelete: () => void;
}) {
  const [alt, setAlt] = useState(image.alt_text);
  useEffect(() => setAlt(image.alt_text), [image.alt_text]);
  return (
    <Stack gap={1}>
      <Box sx={{ position: "relative", aspectRatio: "1 / 1", borderRadius: 3, overflow: "hidden", border: 1, borderColor: "divider", bgcolor: "background.subtle", opacity: busy ? 0.6 : 1 }}>
        <Box component="img" src={image.image} alt={image.alt_text} sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        {isMain && <Chip size="small" color="primary" label="Principal" sx={{ position: "absolute", top: 8, left: 8 }} />}
      </Box>
      <TextField select size="small" value={image.variant ?? ""} disabled={busy} onChange={(e) => onVariant(e.target.value === "" ? null : Number(e.target.value))}
        slotProps={{ select: { displayEmpty: true } }}>
        <MenuItem value="">Todas las variantes</MenuItem>
        {variants.map((v) => <MenuItem key={v.id} value={v.id}>{v.label}</MenuItem>)}
      </TextField>
      <TextField size="small" placeholder="Texto alternativo" value={alt} disabled={busy} onChange={(e) => setAlt(e.target.value)} onBlur={() => alt !== image.alt_text && onAlt(alt)} />
      <Stack direction="row" justifyContent="space-between">
        {!isMain ? <Button size="small" color="inherit" startIcon={<StarOutline />} onClick={onMain} disabled={busy}>Principal</Button> : <span />}
        <IconButton size="small" onClick={onDelete} disabled={busy} aria-label="Eliminar imagen"><DeleteOutline fontSize="small" /></IconButton>
      </Stack>
    </Stack>
  );
}

export function ImagesManager({ productId, images, variants, onChange }: ManagerProps) {
  const [busyId, setBusyId] = useState<number | "upload" | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const list = sortImages(images);
  // La imagen principal es la primera que no pertenece a una variante (o, si no hay, la primera).
  const main = list.find((i) => i.variant === null) ?? list[0];

  async function run(id: number | "upload", action: () => Promise<void>) {
    setBusyId(id);
    setProblems([]);
    try {
      await action();
    } catch (e) {
      setProblems(errorLines(e));
    } finally {
      setBusyId(null);
    }
  }

  const replace = (updated: AdminImage) => onChange(images.map((i) => (i.id === updated.id ? updated : i)));

  async function upload(files: File[]) {
    setBusyId("upload");
    setProblems([]);
    let current = images;
    const failed: string[] = [];
    let order = list.length ? Math.max(...list.map((i) => i.order)) + 1 : 0;
    for (const file of files) {
      try {
        current = [...current, await catalogApi.uploadImage(productId, file, { order: order++ })];
        onChange(current);
      } catch (e) {
        failed.push(...errorLines(e).map((l) => `${file.name}: ${l}`));
      }
    }
    setProblems(failed);
    setBusyId(null);
  }

  async function makeMain(image: AdminImage) {
    // La imagen pasa al inicio (sin variante) y las demás se renumeran detrás.
    const ordered = [image, ...list.filter((i) => i.id !== image.id)];
    let next = images;
    for (const [index, img] of ordered.entries()) {
      const wantsVariant = img.id === image.id ? null : img.variant;
      if (img.order === index && img.variant === wantsVariant) continue;
      const updated = await catalogApi.updateImage(img.id, { order: index, variant: wantsVariant });
      next = next.map((i) => (i.id === updated.id ? updated : i));
    }
    onChange(next);
  }

  return (
    <Stack gap={2}>
      <Picker onFiles={upload} disabled={busyId !== null} label={busyId === "upload" ? "Subiendo…" : "Subir imágenes"} />
      {problems.length > 0 && (
        <Alert severity="error" onClose={() => setProblems([])}>
          <Stack component="ul" sx={{ m: 0, pl: 2 }}>{problems.map((p, i) => <li key={i}>{p}</li>)}</Stack>
        </Alert>
      )}
      {list.length > 0 ? (
        <Box sx={GRID}>
          {list.map((img) => (
            <ImageCard
              key={img.id} image={img} isMain={img.id === main?.id} variants={variants} busy={busyId === img.id}
              onVariant={(variant) => run(img.id, async () => replace(await catalogApi.updateImage(img.id, { variant })))}
              onAlt={(alt_text) => run(img.id, async () => replace(await catalogApi.updateImage(img.id, { alt_text })))}
              onMain={() => run(img.id, () => makeMain(img))}
              onDelete={() => run(img.id, async () => { await catalogApi.deleteImage(img.id); onChange(images.filter((i) => i.id !== img.id)); })}
            />
          ))}
        </Box>
      ) : (
        <Typography color="text.secondary">Este producto aún no tiene imágenes.</Typography>
      )}
      <Typography variant="caption" color="text.secondary">
        Para que una foto solo se muestre con una variante (por ejemplo, el color rojo), elígela en el selector de la foto. Máximo 5 MB por imagen.
      </Typography>
    </Stack>
  );
}
