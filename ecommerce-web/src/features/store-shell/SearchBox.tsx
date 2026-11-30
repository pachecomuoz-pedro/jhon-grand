"use client";

import SearchIcon from "@mui/icons-material/Search";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function SearchBox() {
  const router = useRouter();
  const [text, setText] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (q) router.push(`/buscar?q=${encodeURIComponent(q)}`);
  }

  return (
    <Box component="form" role="search" onSubmit={submit} sx={{ width: "100%" }}>
      <TextField
        fullWidth
        size="small"
        placeholder="Buscar productos"
        value={text}
        onChange={(e) => setText(e.target.value)}
        slotProps={{
          htmlInput: { "aria-label": "Buscar productos" },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
            sx: { borderRadius: 999, bgcolor: "background.subtle", "& fieldset": { border: "none" } },
          },
        }}
      />
    </Box>
  );
}
