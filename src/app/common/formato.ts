const zona = 'America/Tegucigalpa';

/** dd/MM/yyyy HH:mm en la hora del negocio. */
export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-HN', {
    timeZone: zona,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/** Fecha de hoy (YYYY-MM-DD) en la hora del negocio. */
export function hoy(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(
    new Date(),
  );
}

const num = new Intl.NumberFormat('es-HN', { maximumFractionDigits: 2 });
export const numero = (n: number) => num.format(n);

/** 95 → «1 h 35 min» */
export function duracion(min: number): string {
  const t = Math.round(min);
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
