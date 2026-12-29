"use client";

import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Checkbox from "@mui/material/Checkbox";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentProps, type FormEvent } from "react";
import { ApiError } from "@/shared/api/http";
import { errorMessage, fieldErrors } from "@/shared/api/errors";
import { track } from "@/shared/analytics/track";
import { useAuth } from "../AuthProvider";
import { AddressSection, BusinessSection, DocumentsSection, EMPTY_BUSINESS, buildApplicationForm, localFileErrors, type BusinessValues, type Errors, type Files } from "./application";

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

interface Props {
  tab: "login" | "register";
  next: string;
  storeName: string;
  slogan: string;
  logo: string | null;
  /** Tienda B2B: el registro pide negocio, dirección y documentos. */
  approval?: boolean;
}

/** Tarjeta dividida: panel de marca a la izquierda, formularios a la derecha. */
export function AuthPanel({ tab, next, storeName, slogan, logo, approval = false }: Props) {
  const router = useRouter();
  const { status } = useAuth();
  // Tras enviar la solicitud B2B el destino es /solicitud (no la tienda): se fija antes de que la sesión cambie.
  const [dest, setDest] = useState(next);

  useEffect(() => {
    if (status === "authenticated") router.replace(dest);
  }, [status, dest, router]);

  const switchTab = (value: string) =>
    router.replace(`${value === "register" ? "/registro" : "/ingresar"}${next !== "/tienda" ? `?next=${encodeURIComponent(next)}` : ""}`);

  return (
    <Card sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, overflow: "hidden", maxWidth: approval && tab === "register" ? 1040 : 920, mx: "auto" }}>
      <Box
        sx={{
          display: { xs: "none", md: "flex" },
          flexDirection: "column",
          justifyContent: "center",
          gap: 2,
          p: 5,
          bgcolor: "primary.main",
          color: "primary.contrastText",
        }}
      >
        {logo && <Box component="img" src={logo} alt={storeName} sx={{ maxHeight: 64, maxWidth: 200, objectFit: "contain", alignSelf: "flex-start" }} />}
        <Typography variant="h2">{storeName}</Typography>
        <Typography sx={{ opacity: 0.9 }}>{slogan || "Compra fácil, rápido y seguro."}</Typography>
        <Stack component="ul" gap={1} sx={{ m: 0, pl: 2.5, opacity: 0.95 }}>
          <li>Guarda tus direcciones de entrega</li>
          <li>Sigue el estado de tus pedidos</li>
          <li>Tu carrito siempre contigo</li>
        </Stack>
      </Box>

      <Box sx={{ p: { xs: 3, md: 5 } }}>
        <Tabs value={tab} onChange={(_, v) => switchTab(v)} variant="fullWidth" sx={{ mb: 3 }}>
          <Tab value="login" label="Iniciar sesión" />
          <Tab value="register" label="Crear cuenta" />
        </Tabs>
        {tab === "login" ? <LoginForm next={next} /> : <RegisterForm next={next} approval={approval} setDest={setDest} />}
      </Box>
    </Card>
  );
}

function PasswordField(props: { value: string; onChange: (v: string) => void; label?: string; error?: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      label={props.label ?? "Contraseña"}
      type={show ? "text" : "password"}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      error={!!props.error}
      helperText={props.error}
      autoComplete={props.autoComplete}
      required
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton onClick={() => setShow((s) => !s)} edge="end" aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}>
                {show ? <VisibilityOff /> : <Visibility />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

/** Carga el script de Google Identity Services y renderiza el botón oficial. */
function GoogleButton({ next }: { next: string }) {
  const { googleLogin } = useAuth();
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    function initButton() {
      if (!containerRef.current || !window.google) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async ({ credential }: { credential: string }) => {
          setError("");
          try {
            await googleLogin(credential);
            router.replace(next);
          } catch {
            setError("No se pudo iniciar sesión con Google. Intenta de nuevo.");
          }
        },
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        locale: "es_MX",
        width: containerRef.current.offsetWidth || 300,
      });
    }

    if (window.google) {
      initButton();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initButton;
    document.head.appendChild(script);
  }, [googleLogin, next, router]);

  if (!GOOGLE_CLIENT_ID) return null;

  return (
    <Stack gap={1}>
      {error && <Alert severity="error">{error}</Alert>}
      <Box ref={containerRef} sx={{ width: "100%", minHeight: 44 }} />
    </Stack>
  );
}

function LoginForm({ next }: { next: string }) {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password);
      router.replace(next);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "Correo o contraseña incorrectos." : errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap={2}>
      <GoogleButton next={next} />
      {GOOGLE_CLIENT_ID && <Divider><Typography variant="caption" color="text.secondary">o con tu correo</Typography></Divider>}
      <Stack component="form" onSubmit={submit} gap={2}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField label="Correo electrónico" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
        <Link href="/recuperar" variant="body2" sx={{ alignSelf: "flex-end" }}>¿Olvidaste tu contraseña?</Link>
        <Button type="submit" variant="contained" size="large" disabled={busy}>
          {busy ? "Entrando…" : "Iniciar sesión"}
        </Button>
      </Stack>
    </Stack>
  );
}

function LegalConsent({ checked, onChange, error }: { checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  return (
    <Box>
      <FormControlLabel
        control={<Checkbox checked={checked} onChange={(e) => onChange(e.target.checked)} />}
        label={
          <Typography variant="body2">
            He leído y acepto el <Link href="/aviso-de-privacidad" target="_blank" rel="noopener">Aviso de privacidad</Link> y los{" "}
            <Link href="/terminos-y-condiciones" target="_blank" rel="noopener">Términos y condiciones</Link>
          </Typography>
        }
      />
      {error && <Typography variant="caption" color="error">{error}</Typography>}
    </Box>
  );
}

function RegisterForm({ next, approval, setDest }: { next: string; approval: boolean; setDest: (path: string) => void }) {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", password: "" });
  const [marketing, setMarketing] = useState(false); // consentimiento explícito: empieza sin marcar
  const [accepted, setAccepted] = useState(false); // aviso de privacidad y términos (separado de las promociones)
  const [business, setBusiness] = useState<BusinessValues>(EMPTY_BUSINESS);
  const [files, setFiles] = useState<Files>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setErrors({});
    if (!accepted) { setErrors({ accepted: "Debes aceptar para crear tu cuenta." }); return; }
    if (approval) {
      const local = localFileErrors(files);
      if (Object.keys(local).length) { setErrors(local); setError("Revisa los documentos marcados."); return; }
    }
    setBusy(true);
    try {
      if (approval) {
        setDest("/solicitud");
        await register(buildApplicationForm({ ...form, accepts_marketing: marketing ? "true" : "false" }, business, files, true));
        track("alta_enviada");
        router.replace("/solicitud");
      } else {
        await register({ ...form, accepts_marketing: marketing });
        router.replace(next);
      }
    } catch (err) {
      setDest(next);
      const byField = fieldErrors(err);
      setErrors(byField);
      if (!Object.keys(byField).length) setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const text = (key: keyof typeof form, label: string, extra: Partial<ComponentProps<typeof TextField>> = {}) => (
    <TextField
      label={label}
      value={form[key]}
      onChange={(e) => set(key)(e.target.value)}
      error={!!errors[key]}
      helperText={errors[key]}
      {...extra}
    />
  );

  return (
    <Stack gap={2}>
      {!approval && <GoogleButton next={next} />}
      {!approval && GOOGLE_CLIENT_ID && <Divider><Typography variant="caption" color="text.secondary">o con tu correo</Typography></Divider>}
      <Stack component="form" onSubmit={submit} gap={2}>
        {approval && <Alert severity="info">Tu cuenta quedará en revisión. Te avisaremos por correo cuando esté aprobada.</Alert>}
        {error && <Alert severity="error">{error}</Alert>}
        {approval && <Typography variant="h3" component="h2" sx={{ fontSize: "1.1rem" }}>Datos de contacto</Typography>}
        <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
          {text("first_name", "Nombre", { required: true, autoComplete: "given-name", fullWidth: true })}
          {text("last_name", "Apellido", { autoComplete: "family-name", fullWidth: true })}
        </Stack>
        {text("email", "Correo electrónico", { type: "email", required: true, autoComplete: "email" })}
        {text("phone", approval ? "Teléfono" : "Teléfono (opcional)", { type: "tel", autoComplete: "tel", required: approval })}
        <PasswordField value={form.password} onChange={set("password")} error={errors.password} autoComplete="new-password" />
        {approval && (
          <>
            <BusinessSection values={business} onChange={setBusiness} errors={errors} />
            <AddressSection values={business} onChange={setBusiness} errors={errors} />
            <DocumentsSection files={files} onChange={setFiles} errors={errors} />
          </>
        )}
        <LegalConsent checked={accepted} onChange={setAccepted} error={errors.accepted} />
        <FormControlLabel
          control={<Checkbox checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />}
          label={<Typography variant="body2">Quiero recibir promociones y novedades de la tienda</Typography>}
        />
        <Button type="submit" variant="contained" size="large" disabled={busy}>
          {busy ? (approval ? "Enviando solicitud…" : "Creando cuenta…") : approval ? "Enviar solicitud" : "Crear cuenta"}
        </Button>
      </Stack>
    </Stack>
  );
}
