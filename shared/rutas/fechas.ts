const DIAS = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** «HH:MM» a minutos desde la medianoche. */
export function aMinutos(hora: string): number {
  const [h = '0', m = '0'] = hora.split(':');
  return Number(h) * 60 + Number(m);
}

/** Minutos desde la medianoche a «HH:MM». */
export function aHora(minutos: number): string {
  const t = Math.round(minutos);
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Fecha del n-ésimo día de trabajo (0 = el primero) desde `inicio`
 * (YYYY-MM-DD), saltando sábados y domingos si se pide.
 */
export function diaDeTrabajo(
  inicio: string,
  n: number,
  sinFinDeSemana: boolean,
): { fecha: string; etiqueta: string } {
  const d = new Date(`${inicio}T12:00:00Z`);
  const laborable = () =>
    !sinFinDeSemana || (d.getUTCDay() !== 0 && d.getUTCDay() !== 6);
  while (!laborable()) d.setUTCDate(d.getUTCDate() + 1);
  for (let i = 0; i < n; i++) {
    d.setUTCDate(d.getUTCDate() + 1);
    while (!laborable()) d.setUTCDate(d.getUTCDate() + 1);
  }
  return {
    fecha: d.toISOString().slice(0, 10),
    etiqueta: `${DIAS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`,
  };
}
