import { haversineKm } from './geo';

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

/** Holgura sobre la parte de trabajo que le toca a cada base. */
const HOLGURA = 1.1;
/**
 * Un lugar solo puede pasar a otra base si esta queda casi igual de cerca:
 * hasta un 30 % más lejos (o 3 km, lo que sea mayor) que su base cercana.
 */
const FACTOR_FRONTERA = 1.3;
const KM_FRONTERA = 3;

/**
 * A qué base va cada lugar.
 *
 * Cada lugar va a su base más cercana: así ninguna cuadrilla cruza el
 * territorio de otra base. Con cuadrillas fijas, si una base queda con más
 * trabajo que su parte (proporcional a sus cuadrillas), cede lugares de la
 * frontera, los que están casi igual de cerca de otra base con espacio, de
 * menor a mayor rodeo. Lo que no se puede ceder sin mandar gente lejos se
 * queda: esa base terminará más tarde (el plan lo avisa).
 */
export function asignarBases(
  lugares: Lugar[],
  bases: Base[],
  automatico: boolean,
): number[] {
  const activas = bases.flatMap((b, i) =>
    automatico || b.cuadrillas > 0 ? [i] : [],
  );
  if (activas.length <= 1) return lugares.map(() => activas[0] ?? 0);

  const km = lugares.map(l =>
    activas.map(b => ({
      b,
      km: haversineKm(l.lat, l.lon, bases[b]!.lat, bases[b]!.lon),
    })),
  );
  const resultado = km.map(
    opciones => opciones.reduce((a, o) => (o.km < a.km ? o : a)).b,
  );
  if (automatico) return resultado;

  const total = lugares.reduce((s, l) => s + l.carga, 0);
  const carga = (i: number) => (total > 0 ? lugares[i]!.carga : 1);
  const totalUsado = total > 0 ? total : lugares.length;
  const cuadrillas = activas.reduce((s, b) => s + bases[b]!.cuadrillas, 0);
  const tope = new Map(
    activas.map(b => [
      b,
      ((totalUsado * bases[b]!.cuadrillas) / cuadrillas) * HOLGURA,
    ]),
  );
  const usado = new Map(activas.map(b => [b, 0]));
  resultado.forEach((b, i) => usado.set(b, usado.get(b)! + carga(i)));

  // Movidas posibles: lugar de frontera hacia otra base casi igual de cerca.
  const movidas = km
    .flatMap((opciones, i) => {
      const propia = opciones.find(o => o.b === resultado[i])!.km;
      const limite = Math.max(propia * FACTOR_FRONTERA, propia + KM_FRONTERA);
      return opciones
        .filter(o => o.b !== resultado[i] && o.km <= limite)
        .map(o => ({ i, a: o.b, rodeo: o.km - propia }));
    })
    .sort((x, y) => x.rodeo - y.rodeo);

  for (const m of movidas) {
    const desde = resultado[m.i]!;
    if (desde === m.a) continue;
    const c = carga(m.i);
    if (usado.get(desde)! <= tope.get(desde)!) continue;
    if (usado.get(m.a)! + c > tope.get(m.a)!) continue;
    resultado[m.i] = m.a;
    usado.set(desde, usado.get(desde)! - c);
    usado.set(m.a, usado.get(m.a)! + c);
  }
  return resultado;
}
