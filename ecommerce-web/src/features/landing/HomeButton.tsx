"use client";

import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import IconButton from "@mui/material/IconButton";

export function HomeButton() {

  return (
    <IconButton href="/" aria-label={`Landing`}>
      <HomeOutlinedIcon />
    </IconButton>
  );
}
