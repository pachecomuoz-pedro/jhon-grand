import InboxOutlined from "@mui/icons-material/InboxOutlined";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

export function EmptyState({ title, text, actionHref, actionLabel }: { title: string; text?: string; actionHref?: string; actionLabel?: string }) {
  return (
    <Stack alignItems="center" gap={1.5} sx={{ py: 8, textAlign: "center" }}>
      <InboxOutlined sx={{ fontSize: 56, color: "text.disabled" }} />
      <Typography variant="h3">{title}</Typography>
      {text && <Typography color="text.secondary">{text}</Typography>}
      {actionHref && <Button href={actionHref} variant="contained" sx={{ mt: 1 }}>{actionLabel ?? "Volver"}</Button>}
    </Stack>
  );
}
