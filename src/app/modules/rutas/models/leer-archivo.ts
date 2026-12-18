import {
  leerCsv,
  separarEncabezados,
  type Celda,
} from '@shared/rutas/leer-csv';

export interface Archivo {
  nombre: string;
  hojas: string[];
  hoja: string;
  encabezados: string[];
  filas: Celda[][];
}

export const MAX_FILAS = 20_000;
export const MAX_BYTES = 15 * 1024 * 1024;

/** Texto de un CSV: UTF-8, o Windows-1252 si trae caracteres no válidos. */
async function textoDe(archivo: File): Promise<string> {
  const bytes = await archivo.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  return utf8.includes('\uFFFD')
    ? new TextDecoder('windows-1252').decode(bytes)
    : utf8;
}

/**
 * Lee un CSV o Excel en el navegador. El archivo nunca se envía al servidor.
 * En un Excel se lee la hoja indicada (o la primera).
 */
export async function leerArchivo(
  archivo: File,
  hoja?: string,
): Promise<Archivo> {
  if (archivo.size > MAX_BYTES) throw new Error('El archivo pasa de 15 MB');
  const nombre = archivo.name;
  const esExcel = /\.xlsx$/i.test(nombre);
  if (!esExcel && !/\.(csv|txt)$/i.test(nombre)) {
    throw new Error('Use un archivo .csv o .xlsx');
  }
  let datos: Celda[][];
  let hojas: string[] = [];
  let elegida = '';
  if (esExcel) {
    const { default: leerXlsx } = await import('read-excel-file/browser');
    const libro = await leerXlsx(archivo);
    hojas = libro.map(h => h.sheet);
    const h = libro.find(x => x.sheet === hoja) ?? libro[0];
    if (!h) throw new Error('El archivo no tiene hojas');
    elegida = h.sheet;
    datos = h.data as Celda[][];
  } else {
    datos = leerCsv(await textoDe(archivo));
  }
  const limpio = datos.filter(f =>
    f.some(c => c !== null && String(c).trim() !== ''),
  );
  if (limpio.length < 2) throw new Error('El archivo no tiene filas de datos');
  if (limpio.length - 1 > MAX_FILAS) {
    throw new Error(
      `Máximo ${MAX_FILAS.toLocaleString('es-HN')} filas por archivo`,
    );
  }
  return { nombre, hojas, hoja: elegida, ...separarEncabezados(limpio) };
}
