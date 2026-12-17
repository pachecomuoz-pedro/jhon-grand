"use client";

import SearchIcon from "@mui/icons-material/Search";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/shared/api/http";

interface Suggestion {
  name: string;
  slug: string;
  image: string | null;
  brand: string;
  substance: string;
  price: string | null;
  /** Si viene, la opción es una variante concreta y la ficha se abre con ella elegida. */
  variant_id: number | null;
  variant_label: string;
}

/** Identidad de una opción. Con Enter sin elegir nada, MUI pasa el texto escrito (string), no un objeto. */
const keyOf = (o: Option | string) => {
  if (typeof o === "string") return `text:${o}`;
  return "variant_id" in o ? `${o.slug}:${o.variant_id ?? ""}` : o.slug;
};
const productHref = (s: Suggestion) => `/producto/${s.slug}${s.variant_id ? `?variante=${s.variant_id}` : ""}`;

/** Opción final fija: lleva a todos los resultados de lo escrito. */
const ALL = "__all__";
type Option = Suggestion | { slug: typeof ALL; name: string };

export function SearchBox() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);

  // Texto predictivo: pide sugerencias 200 ms después de dejar de escribir y descarta respuestas viejas.
  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) {
      setItems([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      api<Suggestion[]>("/api/catalogo/products/suggest/", { query: { q }, auth: false, signal: ctrl.signal })
        .then(setItems)
        .catch(() => undefined);
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [text]);

  const goSearch = (value: string) => {
    const q = value.trim();
    if (q) router.push(`/buscar?q=${encodeURIComponent(q)}`);
  };

  const q = text.trim();
  const options: Option[] = q.length >= 2 ? [...items, { slug: ALL, name: q }] : [];

  return (
    <Box role="search" sx={{ width: "100%" }}>
      <Autocomplete<Option, false, false, true>
        freeSolo
        fullWidth
        size="small"
        options={options}
        filterOptions={(x) => x}
        inputValue={text}
        onInputChange={(_, v, reason) => reason !== "reset" && setText(v)}
        getOptionLabel={(o) => (typeof o === "string" ? o : o.slug === ALL ? text : o.name)}
        isOptionEqualToValue={(a, b) => keyOf(a) === keyOf(b)}
        onChange={(_, value) => {
          if (!value) return;
          if (typeof value === "string") goSearch(value);
          else if (value.slug === ALL) goSearch(text);
          else router.push(productHref(value as Suggestion));
        }}
        renderOption={(props, o) => {
          const { key, ...rest } = props as typeof props & { key: string };
          if (o.slug === ALL) {
            return (
              <Box component="li" key={key} {...rest} sx={{ gap: 1, fontWeight: 600 }}>
                <SearchIcon fontSize="small" /> Ver todos los resultados para «{o.name}»
              </Box>
            );
          }
          const s = o as Suggestion;
          const detail = [s.brand, s.substance].filter(Boolean).join(" · ");
          const title = s.variant_label ? `${s.name} ${s.variant_label}` : s.name;
          return (
            <Box component="li" key={key} {...rest} sx={{ gap: 1.5 }}>
              <Box sx={{ width: 40, height: 40, borderRadius: 1.5, overflow: "hidden", flex: "0 0 auto", bgcolor: "background.subtle", display: "grid", placeItems: "center" }}>
                {s.image ? <Box component="img" src={s.image} alt="" sx={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <SearchIcon fontSize="small" color="disabled" />}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{title}</Typography>
                {detail && <Typography variant="caption" color="text.secondary" noWrap component="div">{detail}</Typography>}
              </Box>
            </Box>
          );
        }}
        noOptionsText=""
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder="Buscar productos"
            slotProps={{
              htmlInput: { ...params.inputProps, "aria-label": "Buscar productos" },
              input: {
                ...params.InputProps,
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
                sx: { borderRadius: 999, bgcolor: "background.subtle", "& fieldset": { border: "none" } },
              },
            }}
          />
        )}
      />
    </Box>
  );
}
