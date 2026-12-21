"use client";

import ArrowDownwardRounded from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRounded from "@mui/icons-material/ArrowUpwardRounded";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import { landingApi } from "./api";
import { FieldInput } from "./FieldInput";
import type { AdminSection, Data, SchemaSection } from "./types";

function SectionPanel({ schema, section, onSaved, onToggle, onReset, move, expanded, onExpand }: {
  schema: SchemaSection; section: AdminSection; onSaved: (s: AdminSection) => void; onToggle: (enabled: boolean) => void;
  onReset: () => void; move: { up?: () => void; down?: () => void }; expanded: boolean; onExpand: (open: boolean) => void;
}) {
  const [draft, setDraft] = useState<Data>(section.data);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  console.log("SCHEMA", schema, "SECTION", section);

  // Si el servidor devuelve otro contenido (guardar, restaurar), el borrador se alinea.
  useEffect(() => { setDraft(section.data); setDirty(false); }, [section.data]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onSaved(await landingApi.save(section.key, { data: draft }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Accordion expanded={expanded} onChange={(_, open) => onExpand(open)} disableGutters sx={{ border: 1, borderColor: "divider", borderRadius: "12px !important", "&::before": { display: "none" }, overflow: "hidden" }}>
      <AccordionSummary component="div" expandIcon={<ExpandMoreRounded />}>
        <Stack direction="row" alignItems="center" gap={1.5} sx={{ width: "100%", pr: 1 }}>
          <Typography variant="h4" sx={{ flex: 1 }}>{schema.title}</Typography>
          {!section.enabled && <Chip size="small" label="Oculta" />}
          <Stack direction="row" onClick={(e) => e.stopPropagation()} alignItems="center">
            <IconButton size="small" aria-label="Subir sección" disabled={!move.up} onClick={move.up}><ArrowUpwardRounded fontSize="small" /></IconButton>
            <IconButton size="small" aria-label="Bajar sección" disabled={!move.down} onClick={move.down}><ArrowDownwardRounded fontSize="small" /></IconButton>
            <Switch checked={section.enabled} onChange={(e) => onToggle(e.target.checked)} slotProps={{ input: { "aria-label": `Mostrar ${schema.title}` } }} />
          </Stack>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <Stack gap={2.5}>
          {schema.help && <Typography variant="body2" color="text.secondary">{schema.help}</Typography>}
          {error && <Alert severity="error">{error}</Alert>}
          {schema.fields.map((f) => (
            <FieldInput key={f.name} field={f} value={draft[f.name]} onChange={(v) => { setDraft((d) => ({ ...d, [f.name]: v })); setDirty(true); }} />
          ))}
          <Stack direction="row" gap={1.5} justifyContent="space-between" flexWrap="wrap">
            <Button color="inherit" onClick={onReset} disabled={!section.customized || busy}>Restaurar contenido original</Button>
            <Button variant="contained" onClick={save} disabled={!dirty || busy}>{busy ? "Guardando…" : "Guardar sección"}</Button>
          </Stack>
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}

export function LandingEditor() {
  const [schema, setSchema] = useState<SchemaSection[] | null>(null);
  const [sections, setSections] = useState<AdminSection[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [open, setOpen] = useState<string | false>("hero");

  const load = useCallback(async () => {
    try {
      const res = await landingApi.get();
      setSchema(res.schema);
      setSections(res.sections);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const replace = (s: AdminSection) => setSections((all) => all.map((x) => (x.key === s.key ? { ...x, ...s, customized: true } : x)));
  const fail = (e: unknown) => setToast(errorMessage(e));

  async function toggle(key: string, enabled: boolean) {
    try {
      replace(await landingApi.save(key, { enabled }));
      setToast(enabled ? "Sección visible." : "Sección oculta.");
    } catch (e) { fail(e); }
  }

  async function reset(key: string) {
    if (!window.confirm("Se perderán los cambios de esta sección y volverá al contenido original. ¿Continuar?")) return;
    try {
      await landingApi.reset(key);
      await load();
      setToast("Contenido restaurado.");
    } catch (e) { fail(e); }
  }

  async function move(index: number, delta: number) {
    const next = [...sections];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    setSections(next);
    try { await landingApi.order(next.map((s) => s.key)); } catch (e) { fail(e); await load(); }
  }

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!schema) return <Stack gap={2}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={64} />)}</Stack>;

  return (
    <Stack gap={3} sx={{ maxWidth: 900 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2} flexWrap="wrap">
        <div>
          <Typography variant="h2">Página de inicio</Typography>
          <Typography color="text.secondary">Edita los textos, imágenes y videos de la página principal. Cada sección se guarda por separado; el interruptor la muestra u oculta y las flechas cambian su orden.</Typography>
        </div>
        <Button href="/" target="_blank" rel="noopener noreferrer" variant="outlined" color="inherit" endIcon={<OpenInNewRounded />}>Ver página</Button>
      </Stack>
      <Alert severity="info">Los cambios pueden tardar hasta 30 segundos en verse en la página. El logo, los colores y los datos de contacto se editan en Configuración.</Alert>
      <Stack gap={1.5}>
        {sections.map((s, i) => {
          const sc = schema.find((x) => x.key === s.key);
          if (!sc) return null;
          return (
            <SectionPanel key={s.key} schema={sc} section={s} expanded={open === s.key} onExpand={(o) => setOpen(o ? s.key : false)}
              onSaved={(saved) => { replace(saved); setToast("Sección guardada."); }} onToggle={(en) => void toggle(s.key, en)} onReset={() => void reset(s.key)}
              move={{ up: i > 0 ? () => void move(i, -1) : undefined, down: i < sections.length - 1 ? () => void move(i, 1) : undefined }} />
          );
        })}
      </Stack>
      <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast(null)} message={toast} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} />
    </Stack>
  );
}
