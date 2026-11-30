import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

interface Props {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  right?: ReactNode;
  disabled?: boolean;
}

/** Tarjeta seleccionable tipo «radio» (entrega, dirección, forma de pago). */
export function OptionCard({ selected, onSelect, title, description, icon, right, disabled }: Props) {
  return (
    <ButtonBase
      component="div"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      sx={{
        width: "100%", textAlign: "left", display: "flex", alignItems: "flex-start", gap: 1, p: 1.5, borderRadius: 3,
        border: 2, borderColor: selected ? "primary.main" : "divider", bgcolor: selected ? "brandTint" : "background.paper",
        transition: "border-color .15s, background-color .15s",
      }}
    >
      <Box aria-hidden sx={{ flex: "0 0 auto", width: 20, height: 20, mt: 0.5, mr: 0.5, borderRadius: "50%", border: 2, borderColor: selected ? "primary.main" : "text.disabled", display: "grid", placeItems: "center" }}>
        {selected && <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "primary.main" }} />}
      </Box>
      {icon && <Box sx={{ pt: 0.5, color: "text.secondary", display: "flex" }}>{icon}</Box>}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
        {description && <Typography variant="body2" color="text.secondary" component="div">{description}</Typography>}
      </Box>
      {right && <Box sx={{ pt: 0.5 }}>{right}</Box>}
    </ButtonBase>
  );
}
