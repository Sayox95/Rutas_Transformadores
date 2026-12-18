import type { Punto } from './puntos';

/** Puntos que se visitan juntos: el vehículo para en el principal. */
export interface Grupo {
  clave: string;
  puntos: Punto[];
  /** Índice (en `puntos`) del punto donde para el vehículo. */
  principal: number;
  /** Total de cada columna «Sumar» del grupo. */
  sumas: number[];
}

/**
 * Junta los puntos por la columna Grupo (o uno por grupo si no hay). El
 * principal es el que tiene el valor de Tipo indicado; si ninguno lo tiene,
 * el más cercano al centro del grupo.
 */
export function construirGrupos(puntos: Punto[], valorPrincipal = ''): Grupo[] {
  const porClave = new Map<string, Punto[]>();
  for (const p of puntos) {
    const clave = p.grupo || `#${p.id}`;
    porClave.set(clave, [...(porClave.get(clave) ?? []), p]);
  }
  const buscado = valorPrincipal.trim().toLowerCase();
  return [...porClave].map(([clave, ps]) => {
    let principal = buscado
      ? ps.findIndex(p => p.tipo.trim().toLowerCase() === buscado)
      : -1;
    if (principal === -1) principal = masCentral(ps);
    const n = ps[0]?.sumas.length ?? 0;
    const sumas = Array.from({ length: n }, (_, i) =>
      ps.reduce((s, p) => s + (p.sumas[i] ?? 0), 0),
    );
    return {
      clave: clave.startsWith('#') ? ps[0]!.id : clave,
      puntos: ps,
      principal,
      sumas,
    };
  });
}

function masCentral(ps: Punto[]): number {
  const lat = ps.reduce((s, p) => s + p.lat, 0) / ps.length;
  const lon = ps.reduce((s, p) => s + p.lon, 0) / ps.length;
  let mejor = 0;
  let menor = Infinity;
  ps.forEach((p, i) => {
    const d = (p.lat - lat) ** 2 + (p.lon - lon) ** 2;
    if (d < menor) {
      menor = d;
      mejor = i;
    }
  });
  return mejor;
}

/** Minutos de trabajo en un grupo sin contar la caminata. */
export function minutosServicio(
  g: Grupo,
  config: {
    minutosPorGrupo: number;
    minutosPorPunto: number;
    minutosPorUnidad: number[];
  },
): number {
  const puntos = g.puntos.reduce(
    (s, p) => s + (p.tiempoMin ?? config.minutosPorPunto),
    0,
  );
  const unidades = g.sumas.reduce(
    (s, v, i) => s + v * (config.minutosPorUnidad[i] ?? 0),
    0,
  );
  return config.minutosPorGrupo + puntos + unidades;
}
