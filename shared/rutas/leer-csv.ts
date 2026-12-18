/**
 * Lee un CSV a filas de texto. Acepta separador «,», «;» o tabulador
 * (se detecta en la primera línea), campos entre comillas con separadores o
 * saltos de línea dentro, comillas dobles escapadas y BOM.
 */
export function leerCsv(texto: string): string[][] {
  if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1);
  const sep = detectarSeparador(texto);
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (comillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i++;
        } else comillas = false;
      } else campo += c;
    } else if (c === '"' && campo.trim() === '') {
      campo = '';
      comillas = true;
    } else if (c === sep) {
      fila.push(campo.trim());
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo.trim());
      filas.push(fila);
      fila = [];
      campo = '';
    } else campo += c;
  }
  if (campo !== '' || fila.length) {
    fila.push(campo.trim());
    filas.push(fila);
  }
  return filas.filter(f => f.some(c => c !== ''));
}

function detectarSeparador(texto: string): string {
  const fin = texto.search(/\r?\n/);
  const primera = fin === -1 ? texto : texto.slice(0, fin);
  const cuenta = (s: string) => primera.split(s).length - 1;
  const opciones = [';', ',', '\t'].map(s => [s, cuenta(s)] as const);
  opciones.sort((a, b) => b[1] - a[1]);
  return opciones[0]![1] > 0 ? opciones[0]![0] : ',';
}

/** Celda leída de un CSV o de un Excel. */
export type Celda = string | number | boolean | Date | null;

/** Separa encabezados y filas; completa encabezados vacíos o repetidos. */
export function separarEncabezados(filas: Celda[][]): {
  encabezados: string[];
  filas: Celda[][];
} {
  const [primera = [], ...resto] = filas;
  const ancho = Math.max(primera.length, ...resto.map(f => f.length));
  const vistos = new Map<string, number>();
  const encabezados = Array.from({ length: ancho }, (_, i) => {
    const base = String(primera[i] ?? '').trim() || `Columna ${i + 1}`;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return n > 1 ? `${base} (${n})` : base;
  });
  return {
    encabezados,
    filas: resto.map(f =>
      Array.from({ length: ancho }, (_, i) => f[i] ?? null),
    ),
  };
}
