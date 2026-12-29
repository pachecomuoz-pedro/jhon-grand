/** Eventos de medición (GA4). Si no hay ID configurado, `gtag` no existe y no pasa nada. Nunca se envían datos personales. */
type Gtag = (...args: unknown[]) => void;

export function track(event: string, params: Record<string, string | number> = {}): void {
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  if (typeof gtag === "function") gtag("event", event, params);
}
