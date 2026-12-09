/** Solo se permite volver a rutas internas (evita redirecciones a sitios externos). */
export function safeNext(value?: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/tienda";
}
