"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { errorLines, fieldErrors } from "@/shared/api/errors";
import { settingsApi } from "./api";
import { BannersManager } from "./BannersManager";
import { ColorField } from "./ColorField";
import { draftFrom, isDirty, PRESETS, toFormData, type Draft } from "./form";
import { StorePreview } from "./StorePreview";
import type { AdminBanner } from "./types";

const FONTS = ["Roboto", "Cinzel", "Inter", "Poppins", "Montserrat", "Open Sans", "Lato", "Nunito"] as const;
const TABS = ["Identidad", "Colores y estilo", "Contacto", "Envío y pedidos", "Módulos", "Banners", "Google y redes"] as const;

function ImageField({ label, hint, file, current, removed, onFile, onRemove }: {
  label: string; hint: string; file: File | null; current: string | null; removed: boolean;
  onFile: (f: File | null) => void; onRemove: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const shown = url ?? (removed ? null : current);
  return (
    <Stack direction="row" gap={2} alignItems="center">
      <Box sx={{ width: 72, height: 72, borderRadius: 3, border: 1, borderColor: "divider", bgcolor: "background.subtle", display: "grid", placeItems: "center", overflow: "hidden", flexShrink: 0 }}>
        {shown ? <Box component="img" src={shown} alt="" sx={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} /> : <Typography variant="caption" color="text.disabled">Sin imagen</Typography>}
      </Box>
      <Stack gap={0.5}>
        <Typography sx={{ fontWeight: 600 }}>{label}</Typography>
        <Typography variant="caption" color="text.secondary">{hint}</Typography>
        <Stack direction="row" gap={1}>
          <Button component="label" size="small" variant="outlined" color="inherit">
            {shown ? "Cambiar" : "Subir"}
            <input hidden type="file" accept="image/*" onChange={(e) => { onFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
          </Button>
          {shown && <Button size="small" color="inherit" onClick={onRemove}>Quitar</Button>}
        </Stack>
      </Stack>
    </Stack>
  );
}

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <Box>
      <FormControlLabel control={<Switch checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />} label={label} />
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", ml: 6, mt: -0.5 }}>{hint}</Typography>
    </Box>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <Stack gap={2.5} sx={{ pt: 3 }}>{children}</Stack>;
}

export function SettingsEditor() {
  const [saved, setSaved] = useState<Draft | null>(null);
  const [serverLogo, setServerLogo] = useState<string | null>(null);
  const [serverFavicon, setServerFavicon] = useState<string | null>(null);
  const [serverSeoImage, setServerSeoImage] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [banners, setBanners] = useState<AdminBanner[]>([]);
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ok, setOk] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [serverLogoDark, setServerLogoDark] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([settingsApi.get(), settingsApi.banners()])
      .then(([s, b]) => {
        const d = draftFrom(s);
        setSaved(d); setDraft(d); setServerLogo(s.logo); setServerLogoDark(s.logo_dark); setServerFavicon(s.favicon); setServerSeoImage(s.seo_image); setBanners(b);
      })
      .catch((e) => setLoadError(errorLines(e).join(" ")));
  }, []);

  useEffect(() => {
    if (!draft?.logoFile) return setLogoPreview(null);
    const u = URL.createObjectURL(draft.logoFile);
    setLogoPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [draft?.logoFile]);

  const dirty = !!draft && !!saved && isDirty(draft, saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const logoUrl = useMemo(() => logoPreview ?? (draft?.removeLogo ? null : serverLogo), [logoPreview, draft?.removeLogo, serverLogo]);

  if (loadError) return <Alert severity="error">{loadError}</Alert>;
  if (!draft || !saved) return <Skeleton variant="rounded" height={480} />;

  const set = (patch: Partial<Draft>) => { setOk(false); setDraft((d) => ({ ...d!, ...patch })); };
  const text = (key: keyof Draft, label: string, extra: Record<string, unknown> = {}) => (
    <TextField label={label} value={String(draft[key] ?? "")} onChange={(e) => set({ [key]: e.target.value } as Partial<Draft>)} error={!!errors[key]} helperText={errors[key]} fullWidth {...extra} />
  );

  async function save() {
    if (!draft) return;
    setBusy(true); setProblems([]); setErrors({}); setOk(false);
    try {
      const s = await settingsApi.update(toFormData(draft));
      const d = draftFrom(s);
      setSaved(d); setDraft(d); setServerLogo(s.logo); setServerLogoDark(s.logo_dark); setServerFavicon(s.favicon); setServerSeoImage(s.seo_image);
      setOk(true);
    } catch (e) {
      setErrors(fieldErrors(e));
      setProblems(errorLines(e));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap={3}>
      <Box>
        <Typography variant="h2">Configuración de la tienda</Typography>
        <Typography color="text.secondary">Cambia nombre, colores, módulos y banners; la vista previa se actualiza al instante.</Typography>
      </Box>
      {ok && <Alert severity="success" onClose={() => setOk(false)}>Guardado. La tienda mostrará los cambios en menos de un minuto.</Alert>}
      {problems.length > 0 && (
        <Alert severity="error" onClose={() => setProblems([])}>
          <Stack component="ul" sx={{ m: 0, pl: 2 }}>{problems.map((p, i) => <li key={i}>{p}</li>)}</Stack>
        </Alert>
      )}

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) minmax(0, 1.1fr)" }, alignItems: "start" }}>
        <Box>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ borderBottom: 1, borderColor: "divider" }}>
            {TABS.map((t) => <Tab key={t} label={t} />)}
          </Tabs>

          {tab === 0 && (
            <Panel>
              {text("name", "Nombre de la tienda", { required: true })}
              {text("slogan", "Eslogan", { slotProps: { htmlInput: { maxLength: 160 } } })}
              {text("description", "Descripción (pie de página)", { multiline: true, minRows: 3 })}
              <ImageField label="Logo" hint="PNG o SVG con fondo transparente. Máx. 2 MB." file={draft.logoFile} current={serverLogo} removed={draft.removeLogo}
                onFile={(f) => set({ logoFile: f, removeLogo: false })} onRemove={() => set({ logoFile: null, removeLogo: true })} />
              <ImageField label="Logo para fondo oscuro" hint="Versión horizontal clara para el encabezado oscuro. Máx. 2 MB." file={draft.logoDarkFile} current={serverLogoDark} removed={draft.removeLogoDark}
                onFile={(f) => set({ logoDarkFile: f, removeLogoDark: false })} onRemove={() => set({ logoDarkFile: null, removeLogoDark: true })} />
              <ImageField label="Ícono de la pestaña" hint="Imagen cuadrada, ideal 64×64. Máx. 1 MB." file={draft.faviconFile} current={serverFavicon} removed={draft.removeFavicon}
                onFile={(f) => set({ faviconFile: f, removeFavicon: false })} onRemove={() => set({ faviconFile: null, removeFavicon: true })} />
              <TextField select label="Moneda" value={draft.currency} onChange={(e) => set({ currency: e.target.value as Draft["currency"] })}>
                <MenuItem value="MXN">Peso mexicano (MXN)</MenuItem>
                <MenuItem value="USD">Dólar estadounidense (USD)</MenuItem>
              </TextField>
            </Panel>
          )}

          {tab === 1 && (
            <Panel>
              {draft.brand_locked && <Alert severity="info">La identidad visual (colores, tipografías, modo, estilo del encabezado y botones) está fija por la marca de esta tienda. El contenido sigue siendo editable.</Alert>}
              <Box component="fieldset" disabled={draft.brand_locked} sx={{ border: 0, p: 0, m: 0, minWidth: 0, display: "grid", gap: 3, opacity: draft.brand_locked ? 0.55 : 1 }}>
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Paletas listas</Typography>
                <Stack direction="row" gap={1} flexWrap="wrap">
                  {PRESETS.map((p) => (
                    <Chip key={p.name} label={p.name} variant="outlined" onClick={() => set({ primary_color: p.primary, secondary_color: p.secondary, background_color: p.background, text_color: p.text, theme_mode: p.mode })}
                      avatar={<Box sx={{ width: 18, height: 18, borderRadius: "50%", background: `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary} 50%)` }} />} />
                  ))}
                </Stack>
              </Box>
              <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
                <ColorField label="Color principal" value={draft.primary_color} onChange={(v) => set({ primary_color: v })} />
                <ColorField label="Color secundario" value={draft.secondary_color} onChange={(v) => set({ secondary_color: v })} />
                <ColorField label="Fondo" value={draft.background_color} onChange={(v) => set({ background_color: v })} />
                <ColorField label="Texto" value={draft.text_color} onChange={(v) => set({ text_color: v })} />
              </Box>
              <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
                <TextField select label="Modo" value={draft.theme_mode} onChange={(e) => set({ theme_mode: e.target.value as Draft["theme_mode"] })} fullWidth>
                  <MenuItem value="light">Claro</MenuItem><MenuItem value="dark">Oscuro</MenuItem>
                </TextField>
                <TextField select label="Tipografía" value={draft.font_family} onChange={(e) => set({ font_family: e.target.value as Draft["font_family"] })} fullWidth>
                  {FONTS.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
                </TextField>
              </Stack>
              <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
                <TextField select label="Tipografía de títulos" value={draft.heading_font} onChange={(e) => set({ heading_font: e.target.value as Draft["heading_font"] })} fullWidth>
                  <MenuItem value="">Igual que el texto</MenuItem>
                  {FONTS.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
                </TextField>
                <TextField select label="Encabezado y pie" value={draft.header_style} onChange={(e) => set({ header_style: e.target.value as Draft["header_style"] })} fullWidth>
                  <MenuItem value="light">Claro</MenuItem><MenuItem value="dark">Oscuro</MenuItem>
                </TextField>
              </Stack>
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>Redondez de botones: {draft.button_radius}px</Typography>
                <Slider value={draft.button_radius} min={0} max={32} step={1} onChange={(_, v) => set({ button_radius: v as number })} aria-label="Redondez de botones" />
              </Box>
              </Box>
            </Panel>
          )}

          {tab === 2 && (
            <Panel>
              {text("contact_email", "Correo de contacto", { type: "email" })}
              <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
                {text("contact_phone", "Teléfono")}
                {text("whatsapp", "WhatsApp (con lada, solo números)")}
              </Stack>
              {text("address", "Dirección del negocio")}
              {text("business_hours", "Horario de atención", { placeholder: "Lunes a viernes de 9:00 a 18:00" })}
              {text("service_area", "Zona de servicio", { placeholder: "Ciudad de México y área metropolitana" })}
              {text("facebook_url", "Facebook (URL)")}
              {text("instagram_url", "Instagram (URL)")}
              {text("tiktok_url", "TikTok (URL)")}
            </Panel>
          )}

          {tab === 3 && (
            <Panel>
              {text("shipping_flat_rate", "Costo de envío", { type: "number", slotProps: { htmlInput: { min: 0, step: "0.01" } } })}
              {text("free_shipping_threshold", "Envío gratis desde", { type: "number", helperText: errors.free_shipping_threshold ?? "Vacío = el envío nunca es gratis.", slotProps: { htmlInput: { min: 0, step: "0.01" } } })}
              {text("min_order_amount", "Pedido mínimo", { type: "number", slotProps: { htmlInput: { min: 0, step: "0.01" } } })}
              {text("low_stock_threshold", "Avisar de poco stock cuando queden", { type: "number", helperText: errors.low_stock_threshold ?? "Se avisa al personal (campana) cuando una variante llega a esta cantidad o menos, y al agotarse.", slotProps: { htmlInput: { min: 0, step: "1" } } })}
              <Toggle label="Envío a domicilio" hint="Los clientes pueden pedir que se lo lleven." checked={draft.enable_delivery} onChange={(v) => set({ enable_delivery: v })} />
              <Toggle label="Recoger en tienda" hint="Los clientes pasan por su pedido a tu dirección." checked={draft.enable_pickup} onChange={(v) => set({ enable_pickup: v })} />
            </Panel>
          )}

          {tab === 4 && (
            <Panel>
              <Toggle label="Promociones y cupones" hint="Activa descuentos, cupones y regalos por compra. Se administran en «Promociones»." checked={draft.enable_coupons} onChange={(v) => set({ enable_coupons: v })} />
              <Toggle label="Recordatorio de carrito abandonado" hint="Envía un correo a quien dejó productos en el carrito y aceptó recibir promociones (una sola vez por abandono)." checked={draft.enable_abandoned_cart} onChange={(v) => set({ enable_abandoned_cart: v })} />
              {draft.enable_abandoned_cart && text("abandoned_cart_hours", "Enviar el recordatorio después de (horas)", { type: "number", helperText: errors.abandoned_cart_hours ?? "Horas sin cambios en el carrito antes de avisar. Entre 1 y 720.", slotProps: { htmlInput: { min: 1, max: 720, step: "1" } } })}
              <Toggle label="Aprobar clientes nuevos (tienda B2B)" hint="Quien se registre sube sus documentos, queda en revisión y solo compra cuando lo apruebas en Solicitudes y confirma su correo." checked={draft.require_customer_approval} onChange={(v) => set({ require_customer_approval: v })} />
              <Toggle label="Modo mantenimiento" hint="Los clientes ven un aviso en lugar de la tienda. El panel sigue funcionando." checked={draft.maintenance_mode} onChange={(v) => set({ maintenance_mode: v })} />
            </Panel>
          )}

          {tab === 5 && <Box sx={{ pt: 3 }}><BannersManager banners={banners} onChange={setBanners} /></Box>}

          {tab === 6 && (
            <Panel>
              <Alert severity="info">Lo que aparece en Google y al compartir el enlace. Si dejas un campo vacío se usa un texto automático.</Alert>
              {text("seo_home_title", "Título de la página de inicio", { slotProps: { htmlInput: { maxLength: 70 } }, helperText: errors.seo_home_title || "Ideal: hasta 60 caracteres. Ej.: Distribuidora de medicamentos en CDMX | Mi tienda" })}
              {text("seo_home_description", "Descripción de la página de inicio", { multiline: true, minRows: 2, slotProps: { htmlInput: { maxLength: 200 } }, helperText: errors.seo_home_description || "Ideal: entre 120 y 160 caracteres." })}
              {text("seo_catalog_title", "Título del catálogo (/tienda)", { slotProps: { htmlInput: { maxLength: 70 } } })}
              {text("seo_catalog_description", "Descripción del catálogo", { multiline: true, minRows: 2, slotProps: { htmlInput: { maxLength: 200 } } })}
              {text("seo_category_suffix", "Complemento del título de categorías", { placeholder: "para farmacias y hospitales", helperText: errors.seo_category_suffix || "Queda así: «Antibióticos para farmacias y hospitales | Mi tienda». La descripción de cada categoría se edita en Categorías." })}
              {text("analytics_id", "Google Analytics (ID de medición)", { placeholder: "G-XXXXXXXXXX", helperText: errors.analytics_id || "Vacío = no se mide nada. Mide: alta enviada, clic en teléfono, clic en WhatsApp y pedido, sin datos personales." })}
              {text("search_console_token", "Código de verificación de Search Console", { helperText: errors.search_console_token || "Solo el valor de «content» del meta google-site-verification." })}
              <ImageField label="Imagen para compartir" hint="Se recorta a 1200×630. Es la que sale al compartir en WhatsApp, Facebook, etc. Máx. 5 MB." file={draft.seoImageFile} current={serverSeoImage} removed={draft.removeSeoImage}
                onFile={(f) => set({ seoImageFile: f, removeSeoImage: false })} onRemove={() => set({ seoImageFile: null, removeSeoImage: true })} />
            </Panel>
          )}
        </Box>

        <Box sx={{ position: { lg: "sticky" }, top: { lg: 16 } }}>
          <StorePreview draft={draft} logoUrl={logoUrl} banners={banners} />
        </Box>
      </Box>

      {tab !== 5 && (
        <Stack direction="row" gap={2} alignItems="center" justifyContent="flex-end" sx={{ position: "sticky", bottom: 0, py: 2, bgcolor: "background.subtle", borderTop: 1, borderColor: "divider", zIndex: 5 }}>
          {dirty && <Typography variant="body2" color="warning.main">Cambios sin guardar</Typography>}
          <Button color="inherit" disabled={!dirty || busy} onClick={() => { setDraft(saved); setProblems([]); setErrors({}); }}>Descartar</Button>
          <Button variant="contained" size="large" disabled={!dirty || busy} onClick={save}>{busy ? "Guardando…" : "Guardar cambios"}</Button>
        </Stack>
      )}
    </Stack>
  );
}
