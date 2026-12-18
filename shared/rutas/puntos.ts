import { LIMITES_COORDENADAS } from '../constantes';
import type { Mapeo } from './columnas';
import type { Celda } from './leer-csv';
import { aCoordenadas, aNumero, aTexto } from './numeros';

/** Un punto del archivo ya interpretado según el mapeo. */
export interface Punto {
  /** Fila del archivo (1 = primera fila de datos, después del encabezado). */
  fila: number;
  id: string;
  nombre: string;
  lat: number;
  lon: number;
  grupo: string;
  tipo: string;
  /** Minutos de servicio que trae el archivo, o null. */
  tiempoMin: number | null;
  /** Un valor por cada columna «Sumar», en el orden del archivo. */
  sumas: number[];
  /** Un texto por cada columna «Mostrar». */
  mostrar: string[];
}

export interface ErrorFila {
  fila: number;
  mensaje: string;
}

const dentro = (lat: number, lon: number) =>
  lat >= LIMITES_COORDENADAS.latMin &&
  lat <= LIMITES_COORDENADAS.latMax &&
  lon >= LIMITES_COORDENADAS.lonMin &&
  lon <= LIMITES_COORDENADAS.lonMax;

/**
 * Interpreta cada fila con el mapeo. Las filas con problemas se devuelven
 * aparte con su motivo; la pantalla deja excluirlas.
 */
export function construirPuntos(
  filas: Celda[][],
  mapeo: Mapeo,
): { puntos: Punto[]; errores: ErrorFila[] } {
  const col = (rol: string) => mapeo.findIndex(d => d.rol === rol);
  const iId = col('id');
  const iLat = col('latitud');
  const iLon = col('longitud');
  const iCoord = col('coordenadas');
  const iNombre = col('nombre');
  const iGrupo = col('grupo');
  const iTipo = col('tipo');
  const iTiempo = col('tiempo');
  const iSumar = mapeo.flatMap((d, i) => (d.rol === 'sumar' ? [i] : []));
  const iMostrar = mapeo.flatMap((d, i) => (d.rol === 'mostrar' ? [i] : []));

  const puntos: Punto[] = [];
  const errores: ErrorFila[] = [];
  const ids = new Set<string>();

  filas.forEach((f, n) => {
    const fila = n + 1;
    const falla = (mensaje: string) => errores.push({ fila, mensaje });
    const id = iId >= 0 ? aTexto(f[iId] ?? null) : '';
    if (!id) return falla('Sin ID');
    if (ids.has(id)) return falla(`ID repetido: ${id}`);

    let lat: number | null;
    let lon: number | null;
    if (iCoord >= 0) {
      const c = aCoordenadas(f[iCoord] ?? null);
      lat = c?.[0] ?? null;
      lon = c?.[1] ?? null;
    } else {
      lat = aNumero(f[iLat] ?? null);
      lon = aNumero(f[iLon] ?? null);
    }
    if (lat === null || lon === null)
      return falla('Coordenadas vacías o no numéricas');
    if (!dentro(lat, lon)) {
      return falla(
        dentro(lon, lat)
          ? 'Latitud y longitud parecen intercambiadas'
          : 'Coordenadas fuera de Honduras',
      );
    }

    const sumas: number[] = [];
    for (const i of iSumar) {
      const v = f[i] ?? null;
      const t = aTexto(v);
      const num = t === '' ? 0 : aNumero(v);
      if (num === null) return falla(`«${t}» no es un número`);
      sumas.push(num);
    }

    let tiempoMin: number | null = null;
    if (iTiempo >= 0 && aTexto(f[iTiempo] ?? null) !== '') {
      tiempoMin = aNumero(f[iTiempo] ?? null);
      if (tiempoMin === null || tiempoMin < 0)
        return falla('Tiempo de servicio no válido');
    }

    ids.add(id);
    puntos.push({
      fila,
      id,
      nombre: iNombre >= 0 ? aTexto(f[iNombre] ?? null) : '',
      lat,
      lon,
      grupo: iGrupo >= 0 ? aTexto(f[iGrupo] ?? null) : '',
      tipo: iTipo >= 0 ? aTexto(f[iTipo] ?? null) : '',
      tiempoMin,
      sumas,
      mostrar: iMostrar.map(i => aTexto(f[i] ?? null)),
    });
  });
  return { puntos, errores };
}
