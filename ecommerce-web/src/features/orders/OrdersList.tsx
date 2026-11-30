"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Pagination from "@mui/material/Pagination";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import type { Paginated } from "@/shared/api/types";
import { formatDate } from "@/shared/lib/date";
import { formatMoney } from "@/shared/lib/money";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ordersApi } from "./api";
import { FULFILLMENT_LABEL } from "./labels";
import { StatusChip } from "./StatusChip";
import type { OrderListItem } from "./types";
import { MONO_STACK } from "@/shared/theme/fontStack";

const PAGE_SIZE = 20;

export function OrdersList({ currency }: { currency: string }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<OrderListItem> | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError("");
    ordersApi.list(page).then(setData).catch((e) => setError(errorMessage(e)));
  }, [page, attempt]);

  if (error) return <Alert severity="error" action={<Button color="inherit" onClick={() => setAttempt((n) => n + 1)}>Reintentar</Button>}>{error}</Alert>;
  if (!data) return <Stack gap={2}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={96} />)}</Stack>;
  if (!data.count) return <EmptyState title="Aún no tienes pedidos" text="Cuando compres, tus pedidos aparecerán aquí." actionHref="/productos" actionLabel="Explorar productos" />;

  return (
    <Stack gap={2}>
      {data.results.map((o) => (
        <Card key={o.number}>
          <CardActionArea href={`/cuenta/pedidos/${o.number}`} sx={{ p: 2.5 }}>
            <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" gap={1.5}>
              <Box>
                <Stack direction="row" gap={1.5} alignItems="center">
                  <Typography variant="h4" sx={{ fontFamily: MONO_STACK }}>{o.number}</Typography>
                  <StatusChip status={o.status} label={o.status_display} />
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {formatDate(o.created_at)} · {o.item_count} {o.item_count === 1 ? "artículo" : "artículos"} · {FULFILLMENT_LABEL[o.fulfillment]}
                </Typography>
              </Box>
              <Typography sx={{ fontWeight: 800, fontSize: "1.125rem", alignSelf: { sm: "center" } }}>{formatMoney(o.total, currency)}</Typography>
            </Stack>
          </CardActionArea>
        </Card>
      ))}
      <Pagination count={Math.ceil(data.count / PAGE_SIZE)} page={page} onChange={(_, p) => setPage(p)} color="primary" sx={{ display: Math.ceil(data.count / PAGE_SIZE) > 1 ? "flex" : "none", justifyContent: "center", mt: 2 }} />
    </Stack>
  );
}
