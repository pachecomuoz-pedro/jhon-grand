import Typography from "@mui/material/Typography";
import { formatMoney } from "@/shared/lib/money";

interface Props {
  min: string;
  max?: string;
  compareAt?: string | null;
  /** Precio con promoción vigente: se muestra como principal y el normal va tachado. */
  promo?: string | null;
  currency: string;
  size?: "sm" | "lg";
}

/** Precio con «Desde» si hay varios, y precio anterior tachado si hay descuento. */
export function Price({ min, max, compareAt, promo, currency, size = "sm" }: Props) {
  const range = max !== undefined && max !== min;
  const hasPromo = !!promo && Number(promo) < Number(min);
  const main = hasPromo ? promo! : min;
  const struck = hasPromo ? min : compareAt;
  const discounted = struck && Number(struck) > Number(main);
  return (
    <Typography component="div" sx={{ display: "flex", alignItems: "baseline", gap: 1, flexWrap: "wrap" }}>
      {range && <Typography component="span" variant="caption" color="text.secondary">Desde</Typography>}
      <Typography component="span" sx={{ fontWeight: 800, fontSize: size === "lg" ? "1.75rem" : "1.0625rem", color: hasPromo ? "success.dark" : undefined }}>
        {formatMoney(main, currency)}
      </Typography>
      {discounted && (
        <Typography component="span" color="text.disabled" sx={{ textDecoration: "line-through", fontSize: size === "lg" ? "1.0625rem" : "0.875rem" }}>
          {formatMoney(struck!, currency)}
        </Typography>
      )}
    </Typography>
  );
}
