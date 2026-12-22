import { aHora } from '@shared/rutas/fechas';
import type { Plan } from '@shared/rutas/planificar';

export interface Encabezados {
  sumar: string[];
  mostrar: string[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Con varias bases, agrega la columna «Base» después de «Cuadrilla». */
function conBase(
  plan: Plan,
  t: { titulos: string[]; filas: (string | number)[][] },
  baseDeFila: number[],
) {
  if (plan.bases.length < 2) return t;
  return {
    titulos: [t.titulos[0]!, 'Base', ...t.titulos.slice(1)],
    filas: t.filas.map((f, i) => [
      f[0]!,
      plan.bases[baseDeFila[i]!]?.nombre ?? '',
      ...f.slice(1),
    ]),
  };
}

/** Filas de paradas en orden de visita: una por punto. */
export function filasParadas(plan: Plan, enc: Encabezados) {
  const titulos = [
    'Cuadrilla',
    'Día',
    'Fecha',
    'Orden',
    'Grupo',
    'Orden en grupo',
    'ID',
    'Nombre',
    'Principal',
    'Latitud',
    'Longitud',
    'Llegada',
    'Salida',
    ...enc.sumar,
    ...enc.mostrar,
  ];
  const filas: (string | number)[][] = [];
  const baseDeFila: number[] = [];
  for (const c of plan.cuadrillas) {
    for (const d of c.dias) {
      d.paradas.forEach((p, orden) => {
        const g = plan.grupos[p.grupo]!;
        const visita = g.ordenCaminata.slice(
          0,
          g.ordenCaminata.length > 1 ? -1 : undefined,
        );
        visita.forEach((ip, k) => {
          const pt = g.puntos[ip]!;
          baseDeFila.push(c.base);
          filas.push([
            c.nombre,
            d.numero,
            d.fecha,
            orden + 1,
            g.clave,
            k + 1,
            pt.id,
            pt.nombre,
            ip === g.principal ? 'Sí' : '',
            pt.lat,
            pt.lon,
            aHora(p.llegada),
            aHora(p.salida),
            ...pt.sumas,
            ...pt.mostrar,
          ]);
        });
      });
    }
  }
  return conBase(plan, { titulos, filas }, baseDeFila);
}

/** Resumen por cuadrilla y día con los totales de cada columna sumada. */
export function filasResumen(plan: Plan, enc: Encabezados) {
  const titulos = [
    'Cuadrilla',
    'Día',
    'Fecha',
    'Salida',
    'Regreso',
    'Grupos',
    'Puntos',
    ...enc.sumar.map(s => `Total ${s}`),
  ];
  const filas: (string | number)[][] = [];
  const baseDeFila: number[] = [];
  for (const c of plan.cuadrillas) {
    for (const d of c.dias) {
      const grupos = d.paradas.map(p => plan.grupos[p.grupo]!);
      baseDeFila.push(c.base);
      filas.push([
        c.nombre,
        d.numero,
        d.fecha,
        aHora(d.salida),
        aHora(d.regreso),
        grupos.length,
        grupos.reduce((s, g) => s + g.puntos.length, 0),
        ...enc.sumar.map((_, i) =>
          r2(grupos.reduce((s, g) => s + (g.sumas[i] ?? 0), 0)),
        ),
      ]);
    }
    baseDeFila.push(c.base);
    filas.push([
      c.nombre,
      // Quien lea el Excel debe saber que esos horarios no son por calle.
      c.tiemposEstimados ? 'Total (tiempos aproximados)' : 'Total',
      '',
      '',
      '',
      c.grupos.length,
      c.puntos,
      ...c.sumas.map(r2),
    ]);
  }
  // Totales por base, si hay varias.
  if (plan.bases.length > 1) {
    plan.bases.forEach((_b, bi) => {
      const suyas = plan.cuadrillas.filter(c => c.base === bi);
      if (!suyas.length) return;
      baseDeFila.push(bi);
      filas.push([
        `${suyas.length} cuadrilla${suyas.length === 1 ? '' : 's'}`,
        'Total base',
        '',
        '',
        '',
        suyas.reduce((s, c) => s + c.grupos.length, 0),
        suyas.reduce((s, c) => s + c.puntos, 0),
        ...enc.sumar.map((_, i) =>
          r2(suyas.reduce((s, c) => s + (c.sumas[i] ?? 0), 0)),
        ),
      ]);
    });
  }
  return conBase(plan, { titulos, filas }, baseDeFila);
}

function nombreSalida(original: string, ext: string) {
  return `${original.replace(/\.[^.]+$/, '')}-rutas.${ext}`;
}

/** Descarga el resultado en Excel: hojas Paradas y Resumen. */
export async function exportarExcel(
  plan: Plan,
  enc: Encabezados,
  original: string,
) {
  const { default: escribir } = await import('write-excel-file/browser');
  const hoja = (t: { titulos: string[]; filas: (string | number)[][] }) => [
    t.titulos.map(v => ({ value: v, fontWeight: 'bold' as const })),
    ...t.filas.map(f => f.map(v => ({ value: v }))),
  ];
  await escribir([
    {
      sheet: 'Paradas',
      data: hoja(filasParadas(plan, enc)),
      stickyRowsCount: 1,
    },
    {
      sheet: 'Resumen',
      data: hoja(filasResumen(plan, enc)),
      stickyRowsCount: 1,
    },
  ]).toFile(nombreSalida(original, 'xlsx'));
}

const celdaCsv = (v: string | number) => {
  const s = String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Descarga las paradas en CSV (coma y punto decimal, como en Honduras). */
export function exportarCsv(plan: Plan, enc: Encabezados, original: string) {
  const { titulos, filas } = filasParadas(plan, enc);
  const texto =
    '\uFEFF' +
    [titulos, ...filas].map(f => f.map(celdaCsv).join(',')).join('\r\n');
  const url = URL.createObjectURL(
    new Blob([texto], { type: 'text/csv;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreSalida(original, 'csv');
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
