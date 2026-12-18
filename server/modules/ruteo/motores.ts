import { ModosRuteo, type ModoRuteo } from '../../../shared/constantes';
import { ApiError } from '../../plumbing/http';

/** Coordenada [lat, lon], como la manda la app. */
export type Punto = [number, number];

export interface ResultadoMatriz {
  duraciones: (number | null)[][];
  distancias: (number | null)[][];
}

export interface ResultadoTrazado {
  geometria: Punto[];
  duracion: number;
  distancia: number;
}

/** Un motor de ruteo: misma interfaz para openrouteservice y OSRM. */
export interface Motor {
  nombre: string;
  matriz(
    modo: ModoRuteo,
    puntos: Punto[],
    origenes?: number[],
    destinos?: number[],
  ): Promise<ResultadoMatriz>;
  trazado(modo: ModoRuteo, puntos: Punto[]): Promise<ResultadoTrazado>;
}

const AGENTE = 'utcd-rutas/1.0';
const ESPERA_MS = 20_000;

async function pedir(url: string, init: RequestInit = {}): Promise<unknown> {
  const r = await fetch(url, {
    ...init,
    headers: { 'User-Agent': AGENTE, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(ESPERA_MS),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const redondear = (p: number[]): Punto => [
  Math.round(p[1]! * 1e5) / 1e5,
  Math.round(p[0]! * 1e5) / 1e5,
];

/** openrouteservice: requiere llave; la llave nunca sale del servidor. */
export function motorOrs(llave: string): Motor {
  const perfil = (m: ModoRuteo) =>
    m === ModosRuteo.APie ? 'foot-walking' : 'driving-car';
  const cabeceras = {
    Authorization: llave,
    'Content-Type': 'application/json',
  };
  return {
    nombre: 'openrouteservice',
    async matriz(modo, puntos, origenes, destinos) {
      const r = (await pedir(
        `https://api.openrouteservice.org/v2/matrix/${perfil(modo)}`,
        {
          method: 'POST',
          headers: cabeceras,
          body: JSON.stringify({
            locations: puntos.map(([lat, lon]) => [lon, lat]),
            ...(origenes ? { sources: origenes } : {}),
            ...(destinos ? { destinations: destinos } : {}),
            metrics: ['duration', 'distance'],
          }),
        },
      )) as {
        durations?: (number | null)[][];
        distances?: (number | null)[][];
      };
      if (!r.durations || !r.distances) throw new Error('Respuesta incompleta');
      return { duraciones: r.durations, distancias: r.distances };
    },
    async trazado(modo, puntos) {
      const r = (await pedir(
        `https://api.openrouteservice.org/v2/directions/${perfil(modo)}/geojson`,
        {
          method: 'POST',
          headers: cabeceras,
          body: JSON.stringify({
            coordinates: puntos.map(([lat, lon]) => [lon, lat]),
          }),
        },
      )) as {
        features?: {
          geometry: { coordinates: number[][] };
          properties: { summary: { duration?: number; distance?: number } };
        }[];
      };
      const f = r.features?.[0];
      if (!f) throw new Error('Sin ruta');
      return {
        geometria: f.geometry.coordinates.map(redondear),
        duracion: f.properties.summary.duration ?? 0,
        distancia: f.properties.summary.distance ?? 0,
      };
    },
  };
}

/**
 * OSRM público de FOSSGIS (routing.openstreetmap.de), con perfiles a pie y en
 * vehículo. Es un servicio de demostración: se usa como respaldo.
 */
export function motorOsrm(): Motor {
  const base = (m: ModoRuteo) =>
    `https://routing.openstreetmap.de/${
      m === ModosRuteo.APie ? 'routed-foot' : 'routed-car'
    }`;
  const coords = (puntos: Punto[]) =>
    puntos.map(([lat, lon]) => `${lon},${lat}`).join(';');
  return {
    nombre: 'osrm',
    async matriz(modo, puntos, origenes, destinos) {
      const q = new URLSearchParams({ annotations: 'duration,distance' });
      if (origenes) q.set('sources', origenes.join(';'));
      if (destinos) q.set('destinations', destinos.join(';'));
      const r = (await pedir(
        `${base(modo)}/table/v1/driving/${coords(puntos)}?${q}`,
      )) as {
        code?: string;
        durations?: (number | null)[][];
        distances?: (number | null)[][];
      };
      if (r.code !== 'Ok' || !r.durations || !r.distances) {
        throw new Error(r.code ?? 'Respuesta incompleta');
      }
      return { duraciones: r.durations, distancias: r.distances };
    },
    async trazado(modo, puntos) {
      const r = (await pedir(
        `${base(modo)}/route/v1/driving/${coords(puntos)}?overview=full&geometries=geojson`,
      )) as {
        code?: string;
        routes?: {
          geometry: { coordinates: number[][] };
          duration: number;
          distance: number;
        }[];
      };
      const ruta = r.routes?.[0];
      if (r.code !== 'Ok' || !ruta) throw new Error(r.code ?? 'Sin ruta');
      return {
        geometria: ruta.geometry.coordinates.map(redondear),
        duracion: ruta.duration,
        distancia: ruta.distance,
      };
    },
  };
}

/** Motores en orden de preferencia: openrouteservice si hay llave, luego OSRM. */
export function motores(llave: string | undefined): Motor[] {
  return llave ? [motorOrs(llave), motorOsrm()] : [motorOsrm()];
}

/** Prueba cada motor en orden; si ninguno responde, 502. */
export async function conRespaldo<T>(
  lista: Motor[],
  usar: (m: Motor) => Promise<T>,
): Promise<{ motor: string; resultado: T }> {
  for (const m of lista) {
    try {
      return { motor: m.nombre, resultado: await usar(m) };
    } catch {
      // Sigue con el siguiente motor. El error no se registra: puede traer la llave.
    }
  }
  throw new ApiError(502, 'El motor de ruteo no respondió. Intente de nuevo.');
}
