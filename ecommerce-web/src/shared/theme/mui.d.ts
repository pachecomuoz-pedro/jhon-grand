import "@mui/material/styles";
import "@mui/material/Chip";
import "@mui/material/LinearProgress";

/** Extiende la paleta de MUI con los tokens propios. */
declare module "@mui/material/styles" {
  interface Palette {
    promo: Palette["primary"];
    brandTint: string;
  }

  interface PaletteOptions {
    promo?: PaletteOptions["primary"];
    brandTint?: string;
  }

  interface TypeBackground {
    subtle: string;
  }
}

/** Permite color="promo" en Chip. */
declare module "@mui/material/Chip" {
  interface ChipPropsColorOverrides {
    promo: true;
  }
}

/** Permite color="promo" en LinearProgress. */
declare module "@mui/material/LinearProgress" {
  interface LinearProgressPropsColorOverrides {
    promo: true;
  }
}
