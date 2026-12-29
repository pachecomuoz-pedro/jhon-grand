"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { api } from "@/shared/api/http";
import { errorMessage } from "@/shared/api/errors";

interface Page { slug: string; title: string; body: string; is_template: boolean }

function PageForm({ page, onSaved }: { page: Page; onSaved: (p: Page) => void }) {
  const [title, setTitle] = useState(page.title);
  const [body, setBody] = useState(page.body);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setBusy(true); setMsg(null);
    try {
      const saved = await api<Page>(`/api/tienda/admin/legal/${page.slug}/`, { method: "PATCH", body: { title, body } });
      onSaved(saved);
      setMsg({ ok: true, text: "Guardado." });
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e, "No se pudo guardar.") });
    } finally { setBusy(false); }
  }
  return (
    <Card sx={{ p: 3 }}>
      <Stack gap={2}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
          <Typography variant="h3">{page.title}</Typography>
          <Link href={`/${page.slug}`} target="_blank" rel="noopener">Ver en la tienda</Link>
        </Stack>
        {page.is_template && <Alert severity="warning">Todavía es una plantilla: reemplaza los «[Pegar aquí el texto del cliente]» con el texto revisado por el abogado.</Alert>}
        <TextField label="Título" value={title} onChange={(e) => setTitle(e.target.value)} />
        <TextField
          label="Texto" value={body} onChange={(e) => setBody(e.target.value)} multiline minRows={14} fullWidth
          helperText="Separa los párrafos con una línea en blanco. Una línea que empiece con «## » es un subtítulo."
        />
        {msg && <Alert severity={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
        <Button variant="contained" onClick={save} disabled={busy} sx={{ alignSelf: "flex-start" }}>{busy ? "Guardando…" : "Guardar"}</Button>
      </Stack>
    </Card>
  );
}

/** Aviso de privacidad y términos y condiciones: el texto lo aporta el cliente. */
export function LegalEditor() {
  const [pages, setPages] = useState<Page[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Page[]>("/api/tienda/admin/legal/").then(setPages).catch((e) => setError(errorMessage(e, "No se pudieron cargar los textos.")));
  }, []);
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!pages) return <Skeleton variant="rounded" height={400} />;
  return (
    <Stack gap={3}>
      <Typography color="text.secondary">Estas páginas se enlazan en el pie de la tienda, en el registro y en la solicitud de alta.</Typography>
      {pages.map((p) => (
        <PageForm key={p.slug} page={p} onSaved={(s) => setPages((all) => all!.map((x) => (x.slug === s.slug ? s : x)))} />
      ))}
    </Stack>
  );
}
