"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useState } from "react";
import { formatMoney } from "@/shared/lib/money";
import type { DayStat } from "./types";

const W = 720, H = 220, PAD = { top: 12, right: 8, bottom: 26, left: 44 };

/** Fecha «YYYY-MM-DD» sin pasar por zonas horarias. */
export function dayLabel(iso: string, long = false): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });
}

/** Tope «redondo» del eje (1, 2, 5 × 10ⁿ) para que las líneas de la cuadrícula tengan valores limpios. */
function niceMax(value: number): number {
  if (value <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

const compact = new Intl.NumberFormat("es-MX", { notation: "compact", maximumFractionDigits: 1 });

/** Ventas por día: una sola serie (el título la nombra), con lectura al pasar el cursor. */
export function SalesChart({ daily, currency }: { daily: DayStat[]; currency: string }) {
  const theme = useTheme();
  const [hover, setHover] = useState<number | null>(null);
  const values = daily.map((d) => Number(d.sales));
  const max = niceMax(Math.max(...values, 0));
  const plotW = W - PAD.left - PAD.right, plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / daily.length;
  const barW = Math.max(slot - 2, 1); // 2 px de aire entre barras
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const shown = hover ?? null;
  const labelEvery = Math.ceil(daily.length / 6);

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ minHeight: 22 }} aria-live="polite">
        {shown !== null
          ? `${dayLabel(daily[shown].date, true)} · ${daily[shown].orders} ${daily[shown].orders === 1 ? "pedido" : "pedidos"} · ${formatMoney(daily[shown].sales, currency)}`
          : "Pasa el cursor sobre una barra para ver el detalle del día."}
      </Typography>
      <Box component="svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Ventas por día" sx={{ width: "100%", height: "auto", display: "block" }} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={theme.palette.divider} strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill={theme.palette.text.secondary}>{compact.format(t)}</text>
          </g>
        ))}
        {daily.map((d, i) => {
          const v = values[i];
          const x = PAD.left + i * slot + (slot - barW) / 2;
          const top = y(v);
          const h = Math.max(PAD.top + plotH - top, v > 0 ? 2 : 0);
          const r = Math.min(4, barW / 2, h);
          return (
            <g key={d.date}>
              {h > 0 && (
                <path
                  d={`M${x},${PAD.top + plotH} V${PAD.top + plotH - h + r} Q${x},${PAD.top + plotH - h} ${x + r},${PAD.top + plotH - h} H${x + barW - r} Q${x + barW},${PAD.top + plotH - h} ${x + barW},${PAD.top + plotH - h + r} V${PAD.top + plotH} Z`}
                  fill={theme.palette.primary.main} opacity={shown === null || shown === i ? 1 : 0.45}
                />
              )}
              {/* zona de captura de toda la columna: más grande que la barra */}
              <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}>
                <title>{`${dayLabel(d.date)}: ${formatMoney(d.sales, currency)}`}</title>
              </rect>
              {i % labelEvery === 0 && (
                <text x={x + barW / 2} y={H - 8} textAnchor="middle" fontSize={11} fill={theme.palette.text.secondary}>{dayLabel(d.date)}</text>
              )}
            </g>
          );
        })}
      </Box>
    </Box>
  );
}
