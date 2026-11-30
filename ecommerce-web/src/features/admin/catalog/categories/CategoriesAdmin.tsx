"use client";

import AddIcon from "@mui/icons-material/Add";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import EditOutlined from "@mui/icons-material/EditOutlined";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { errorLines } from "@/shared/api/errors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { catalogApi } from "../api";
import type { AdminCategory } from "../types";
import { useCategories } from "../useCategories";
import { CategoryDialog } from "./CategoryDialog";

export function CategoriesAdmin() {
  const { categories, labels, error, reload } = useCategories();
  const [dialog, setDialog] = useState<{ open: boolean; category: AdminCategory | null }>({ open: false, category: null });
  const [toDelete, setToDelete] = useState<AdminCategory | null>(null);
  const [problems, setProblems] = useState<string[]>([]);

  // Orden: principales primero y sus hijas debajo (por «order» y nombre).
  const sorted = useMemo(() => {
    const list = categories ?? [];
    const children = (parent: number | null) => list.filter((c) => c.parent === parent).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    const out: { category: AdminCategory; depth: number }[] = [];
    const walk = (parent: number | null, depth: number) => children(parent).forEach((c) => { out.push({ category: c, depth }); walk(c.id, depth + 1); });
    walk(null, 0);
    return out;
  }, [categories]);

  async function act(action: () => Promise<unknown>) {
    setProblems([]);
    try {
      await action();
      reload();
    } catch (e) {
      setProblems(errorLines(e));
    }
  }

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!categories) return <Skeleton variant="rounded" height={320} />;

  return (
    <Stack gap={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography color="text.secondary">{categories.length} {categories.length === 1 ? "categoría" : "categorías"}</Typography>
        <Button startIcon={<AddIcon />} variant="contained" onClick={() => setDialog({ open: true, category: null })}>Nueva categoría</Button>
      </Stack>
      {problems.length > 0 && <Alert severity="error" onClose={() => setProblems([])}>{problems.join(" ")}</Alert>}

      {!categories.length ? (
        <EmptyState title="Aún no hay categorías" text="Crea la primera para poder agregar productos." />
      ) : (
        <Card>
          <TableContainer>
            <Table sx={{ minWidth: 560 }}>
              <TableHead>
                <TableRow><TableCell>Categoría</TableCell><TableCell>Orden</TableCell><TableCell>Activa</TableCell><TableCell align="right">Acciones</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {sorted.map(({ category: c, depth }) => (
                  <TableRow key={c.id} hover>
                    <TableCell>
                      <Stack direction="row" gap={1.5} alignItems="center" sx={{ pl: depth * 3 }}>
                        <Avatar src={c.image ?? undefined} variant="rounded" sx={{ width: 36, height: 36, fontSize: 16 }}>{c.name.charAt(0).toUpperCase()}</Avatar>
                        <Typography sx={{ fontWeight: depth === 0 ? 700 : 500 }}>{c.name}</Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>{c.order}</TableCell>
                    <TableCell><Switch checked={c.is_active} onChange={(e) => act(() => catalogApi.updateCategory(c.id, { is_active: e.target.checked }))} slotProps={{ input: { "aria-label": `Activar ${c.name}` } }} /></TableCell>
                    <TableCell align="right">
                      <IconButton onClick={() => setDialog({ open: true, category: c })} aria-label={`Editar ${c.name}`}><EditOutlined /></IconButton>
                      <IconButton onClick={() => setToDelete(c)} aria-label={`Eliminar ${c.name}`}><DeleteOutline /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <CategoryDialog open={dialog.open} category={dialog.category} categories={categories} labels={labels} onClose={() => setDialog({ open: false, category: null })} onSaved={reload} />

      <Dialog open={!!toDelete} onClose={() => setToDelete(null)}>
        <DialogTitle>¿Eliminar «{toDelete?.name}»?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">Si tiene productos o subcategorías no se podrá eliminar; en ese caso desactívala.</Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button color="inherit" onClick={() => setToDelete(null)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={() => { const c = toDelete!; setToDelete(null); act(() => catalogApi.deleteCategory(c.id)); }}>Eliminar</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
