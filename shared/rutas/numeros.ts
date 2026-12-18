import type { Celda } from './leer-csv';

/**
 * Convierte una celda a número. Acepta coma o punto decimal y separador de
 * miles («1.234,5», «1,234.5», «-87,97»). Devuelve null si no es número.
 */
export function aNumero(v: Celda): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.trim().replace(/\s/g, '').replace(/^\+/, '');
  if (!s) return null;
  const coma = s.lastIndexOf(',');
  const punto = s.lastIndexOf('.');
  if (coma >= 0 && punto >= 0) {
    s =
      coma > punto
        ? s.replace(/\./g, '').replace(',', '.')
        : s.replace(/,/g, '');
  } else if (coma >= 0) {
    s =
      (s.match(/,/g) ?? []).length > 1
        ? s.replace(/,/g, '')
        : s.replace(',', '.');
  }
  if (!/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Lee «lat, lon» o «lat lon» o «lat;lon» de una sola celda. */
export function aCoordenadas(v: Celda): [number, number] | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/[()[\]]/g, '');
  let partes = s.split(/\s*[;|]\s*|\s+/).filter(Boolean);
  if (partes.length === 2 && partes.some(p => p.endsWith(','))) {
    partes = partes.map(p => p.replace(/,$/, ''));
  }
  if (partes.length !== 2) {
    const comas = s.split(',').map(p => p.trim());
    if (comas.length === 2) partes = comas;
    else if (comas.length === 4)
      partes = [`${comas[0]}.${comas[1]}`, `${comas[2]}.${comas[3]}`];
    else return null;
  }
  const lat = aNumero(partes[0]!);
  const lon = aNumero(partes[1]!);
  return lat === null || lon === null ? null : [lat, lon];
}

/** Texto de una celda para mostrar o agrupar. */
export function aTexto(v: Celda): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
}
