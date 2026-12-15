"use client";

import HomeIcon from '@mui/icons-material/Home';
import IconButton from "@mui/material/IconButton";

export function HomeButton() {

  return (
    <IconButton href="/" aria-label={`Landing`}>
      <HomeIcon />
    </IconButton>
  );
}
