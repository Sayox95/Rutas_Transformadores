/** Colores bien distintos para las cuadrillas en el mapa. */
const BASE = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#9333ea',
  '#ea580c',
  '#0891b2',
  '#ca8a04',
  '#db2777',
  '#4f46e5',
  '#059669',
  '#b91c1c',
  '#7c3aed',
];

export function colorCuadrilla(i: number): string {
  if (i < BASE.length) return BASE[i]!;
  const h = Math.round((i * 137.508) % 360);
  return `hsl(${h} 70% 42%)`;
}

/** Nombre de la cuadrilla: A, B, …, Z, AA, AB… */
export function nombreCuadrilla(i: number): string {
  let s = '';
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `Cuadrilla ${s}`;
}
