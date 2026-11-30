"use client";

import ShoppingCartOutlined from "@mui/icons-material/ShoppingCartOutlined";
import Badge from "@mui/material/Badge";
import IconButton from "@mui/material/IconButton";
import { useCart } from "./CartProvider";

export function CartButton() {
  const { count } = useCart();
  return (
    <IconButton href="/carrito" aria-label={`Carrito, ${count} artículos`}>
      <Badge badgeContent={count} color="secondary" max={99}>
        <ShoppingCartOutlined />
      </Badge>
    </IconButton>
  );
}
