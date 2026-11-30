"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/shared/api/errors";
import { catalogApi } from "./api";
import type { AdminCategory } from "./types";

/** Todas las categorías (activas e inactivas) con su etiqueta jerárquica «Padre › Hija». */
export function useCategories() {
  const [categories, setCategories] = useState<AdminCategory[] | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(() => {
    catalogApi.categories().then(setCategories).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(reload, [reload]);

  const labels = useMemo(() => {
    const byId = new Map((categories ?? []).map((c) => [c.id, c]));
    const label = (c: AdminCategory): string => {
      const parent = c.parent ? byId.get(c.parent) : undefined;
      return (parent ? `${label(parent)} › ` : "") + c.name;
    };
    return new Map((categories ?? []).map((c) => [c.id, label(c)]));
  }, [categories]);

  return { categories, labels, error, reload };
}
