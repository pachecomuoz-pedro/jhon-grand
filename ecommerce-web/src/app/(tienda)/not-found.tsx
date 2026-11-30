import { EmptyState } from "@/shared/ui/EmptyState";

export default function NotFound() {
  return <EmptyState title="No encontramos esta página" text="Puede que el producto o la categoría ya no esté disponible." actionHref="/productos" actionLabel="Ver productos" />;
}
