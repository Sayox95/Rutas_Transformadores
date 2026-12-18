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
 * A qué base va cada lugar.
 *
 * - Automático: a la más cercana; después cada base calcula sus cuadrillas.
 * - Con cuadrillas fijas: a la más cercana mientras no pase de su parte del
 *   trabajo (proporcional a sus cuadrillas). Primero se asignan los lugares
 *   que más pierden si no van a su base cercana.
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

  const cercanas = lugares.map(l =>
    activas
      .map(b => ({
        b,
        km: haversineKm(l.lat, l.lon, bases[b]!.lat, bases[b]!.lon),
      }))
      .sort((x, y) => x.km - y.km),
  );
  if (automatico) return cercanas.map(c => c[0]!.b);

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

  // Lo que pierde cada lugar si no va a su base más cercana.
  const orden = lugares
    .map((_, i) => i)
    .sort(
      (a, b) =>
        cercanas[b]![1]!.km -
        cercanas[b]![0]!.km -
        (cercanas[a]![1]!.km - cercanas[a]![0]!.km),
    );
  const resultado: number[] = lugares.map(() => 0);
  for (const i of orden) {
    const c = carga(i);
    const libre = cercanas[i]!.find(
      ({ b }) => usado.get(b)! + c <= tope.get(b)!,
    );
    const elegida =
      libre?.b ??
      activas.reduce((mejor, b) =>
        (usado.get(b)! + c) / tope.get(b)! <
        (usado.get(mejor)! + c) / tope.get(mejor)!
          ? b
          : mejor,
      );
    resultado[i] = elegida;
    usado.set(elegida, usado.get(elegida)! + c);
  }
  return resultado;
}
