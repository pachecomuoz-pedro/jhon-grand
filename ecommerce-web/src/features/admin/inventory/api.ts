import { api } from "@/shared/api/http";
import type { InventoryResponse } from "./types";

export const inventoryApi = {
  list: (query: { search?: string; level?: string; page?: number }, signal?: AbortSignal) =>
    api<InventoryResponse>("/api/catalogo/admin/inventory/", { query, signal }),
};
