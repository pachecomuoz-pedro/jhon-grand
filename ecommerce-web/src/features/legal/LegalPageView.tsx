import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { notFound } from "next/navigation";
import { formatDay } from "@/shared/lib/date";
import { getLegalPage } from "./server";

type Block = { kind: "h" | "p"; text: string };

/** Cuerpo: párrafos separados por una línea en blanco; «## » al inicio marca un subtítulo. */
export function parseLegalBody(body: string): Block[] {
  return body
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => (b.startsWith("## ") ? { kind: "h", text: b.slice(3).trim() } : { kind: "p", text: b }));
}

export async function LegalPageView({ slug }: { slug: string }) {
  const page = await getLegalPage(slug);
  if (!page) notFound();
  return (
    <Container maxWidth="md" sx={{ py: { xs: 4, md: 7 } }}>
      <Typography variant="h1" component="h1" sx={{ mb: 1 }}>{page.title}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>Última actualización: {formatDay(page.updated_at.slice(0, 10))}</Typography>
      {parseLegalBody(page.body).map((b, i) =>
        b.kind === "h" ? (
          <Typography key={i} variant="h2" component="h2" sx={{ fontSize: "1.35rem", mt: 4, mb: 1.5 }}>{b.text}</Typography>
        ) : (
          <Typography key={i} sx={{ whiteSpace: "pre-line", mb: 2, lineHeight: 1.7 }}>{b.text}</Typography>
        ),
      )}
    </Container>
  );
}
