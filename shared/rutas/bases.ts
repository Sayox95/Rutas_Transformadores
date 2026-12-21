import { ESTIMACION, haversineKm } from './geo';

export interface Base {
  nombre: string;
  lat: number;
  lon: number;
  /** Cuadrillas que salen de esta base (no se usa en automático). */
  cuadrillas: number;
}

interface Lugar {
  lat: number;
  lon: number;
  carga: number;
}

/**
 * Un lugar solo puede pasar a otra base si esta queda casi igual de cerca:
 * hasta un 50 % más de manejo, o 10 minutos más, lo que sea mayor.
 */
const FACTOR_FRONTERA = 1.5;
const MINUTOS_FRONTERA = 10;

/** Minutos de manejo estimados en línea recta (si no hay motor). */
export function minutosEstimados(lugares: Lugar[], bases: Base[]): number[][] {
  const { kmh, rodeo } = ESTIMACION.vehiculo;
  return lugares.map(l =>
    bases.map(
      b => ((haversineKm(l.lat, l.lon, b.lat, b.lon) * rodeo) / kmh) * 60,
    ),
  );
}

/**
 * A qué base va cada lugar. `minutos[lugar][base]` es el manejo desde cada
 * base, por carretera si hubo motor: la línea recta cruza montañas.
 *
 * Cada lugar va a la base con menos manejo, así ninguna cuadrilla cruza el
 * territorio de otra. Con cuadrillas fijas se equilibra después: un lugar de
 * frontera (otra base casi igual de cerca) pasa a esa base si allí cada
 * cuadrilla queda con menos trabajo que en la suya. Se mueven primero los de
 * menor rodeo. Lo que no se puede mover sin mandar gente lejos se queda, y el
 * plan avisa si una base termina mucho después.
 */
export function asignarBases(
  lugares: Lugar[],
  bases: Base[],
  automatico: boolean,
  minutos: number[][] = minutosEstimados(lugares, bases),
): number[] {
  const activas = bases.flatMap((b, i) =>
    automatico || b.cuadrillas > 0 ? [i] : [],
  );
  if (activas.length <= 1) return lugares.map(() => activas[0] ?? 0);

  const costo = (i: number, b: number) => minutos[i]![b]!;
  const resultado = lugares.map((_, i) =>
    activas.reduce((a, b) => (costo(i, b) < costo(i, a) ? b : a)),
  );
  if (automatico) return resultado;

  const total = lugares.reduce((s, l) => s + l.carga, 0);
  const carga = (i: number) => (total > 0 ? lugares[i]!.carga : 1);
  const usado = new Map(activas.map(b => [b, 0]));
  resultado.forEach((b, i) => usado.set(b, usado.get(b)! + carga(i)));
  const porCuadrilla = (b: number, extra = 0) =>
    (usado.get(b)! + extra) / bases[b]!.cuadrillas;

  // Movidas posibles: lugar de frontera hacia otra base casi igual de cerca.
  const movidas = lugares
    .flatMap((_, i) => {
      const propia = costo(i, resultado[i]!);
      const limite = Math.max(
        propia * FACTOR_FRONTERA,
        propia + MINUTOS_FRONTERA,
      );
      return activas
        .filter(b => b !== resultado[i] && costo(i, b) <= limite)
        .map(b => ({ i, a: b, rodeo: costo(i, b) - propia }));
    })
    .sort((x, y) => x.rodeo - y.rodeo);

  // Varias pasadas: al aliviar una base, otra puede quedar como la más cargada.
  for (let pasada = 0; pasada < 3; pasada++) {
    let cambio = false;
    for (const m of movidas) {
      const desde = resultado[m.i]!;
      if (desde === m.a) continue;
      const c = carga(m.i);
      // Solo si la base que recibe sigue con menos trabajo por cuadrilla.
      if (porCuadrilla(m.a, c) >= porCuadrilla(desde)) continue;
      resultado[m.i] = m.a;
      usado.set(desde, usado.get(desde)! - c);
      usado.set(m.a, usado.get(m.a)! + c);
      cambio = true;
    }
    if (!cambio) break;
  }
  return resultado;
}
