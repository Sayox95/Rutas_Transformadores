/** Generador pseudoaleatorio con semilla: mismo archivo, mismo resultado. */
export function aleatorio(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Recorrido cerrado que sale de `inicio`, visita `indices` y vuelve, sobre una
 * matriz de costos. Vecino más cercano y luego 2-opt.
 */
export function recorridoCerrado(
  matriz: number[][],
  inicio: number,
  indices: number[],
): number[] {
  const ruta = [inicio];
  const resto = new Set(indices.filter(i => i !== inicio));
  while (resto.size) {
    const ultimo = ruta[ruta.length - 1]!;
    let mejor = -1;
    let menor = Infinity;
    for (const i of resto) {
      const c = matriz[ultimo]![i]!;
      if (c < menor) {
        menor = c;
        mejor = i;
      }
    }
    ruta.push(mejor);
    resto.delete(mejor);
  }
  ruta.push(inicio);
  return dosOpt(matriz, ruta);
}

/** Mejora un recorrido invirtiendo tramos mientras baje el costo. */
export function dosOpt(matriz: number[][], ruta: number[]): number[] {
  const r = [...ruta];
  const c = (a: number, b: number) => matriz[r[a]!]![r[b]!]!;
  let mejora = true;
  let vueltas = 0;
  while (mejora && vueltas++ < 200) {
    mejora = false;
    for (let i = 1; i < r.length - 2; i++) {
      for (let j = i + 1; j < r.length - 1; j++) {
        const delta = c(i - 1, j) + c(i, j + 1) - c(i - 1, i) - c(j, j + 1);
        if (delta < -1e-6) {
          r.splice(i, j - i + 1, ...r.slice(i, j + 1).reverse());
          mejora = true;
        }
      }
    }
  }
  return r;
}

/** Costo total de un recorrido. */
export function costo(matriz: number[][], ruta: number[]): number {
  let s = 0;
  for (let i = 1; i < ruta.length; i++) s += matriz[ruta[i - 1]!]![ruta[i]!]!;
  return s;
}

interface Lugar {
  lat: number;
  lon: number;
  /** Carga de trabajo (minutos). */
  carga: number;
}

/**
 * Reparte lugares entre k cuadrillas: zonas compactas con carga de trabajo
 * parecida. K-means++ con asignación limitada por capacidad, varias semillas;
 * gana el reparto con menor diferencia de carga y luego el más compacto.
 */
export function repartir(lugares: Lugar[], k: number, intentos = 12): number[] {
  const n = lugares.length;
  if (k <= 1 || n === 0) return lugares.map(() => 0);
  if (k >= n) return lugares.map((_, i) => i);
  const total = lugares.reduce((s, l) => s + l.carga, 0) || n;
  const cargas = lugares.map(l => (total === n ? 1 : l.carga));
  const tope = (total / k) * 1.08;
  const cosLat = Math.cos(
    ((lugares.reduce((s, l) => s + l.lat, 0) / n) * Math.PI) / 180,
  );
  const d2 = (
    a: { lat: number; lon: number },
    b: { lat: number; lon: number },
  ) => (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * cosLat) ** 2;

  let mejor: number[] = [];
  let mejorPuntaje = Infinity;
  for (let intento = 0; intento < intentos; intento++) {
    const azar = aleatorio(intento * 7919 + n);
    // Semillas k-means++.
    const centros = [{ ...lugares[Math.floor(azar() * n)]! }];
    while (centros.length < k) {
      const ds = lugares.map(l => Math.min(...centros.map(c => d2(l, c))));
      let r = azar() * ds.reduce((a, b) => a + b, 0);
      let elegido = 0;
      for (; elegido < n - 1; elegido++) {
        r -= ds[elegido]!;
        if (r <= 0) break;
      }
      centros.push({ ...lugares[elegido]! });
    }

    let asignacion = new Array<number>(n).fill(0);
    for (let iter = 0; iter < 30; iter++) {
      // Primero los que más pierden si no van a su centro preferido.
      const orden = lugares
        .map((l, i) => {
          const ds = centros.map(c => d2(l, c)).sort((a, b) => a - b);
          return { i, urgencia: (ds[1] ?? 0) - ds[0]! };
        })
        .sort((a, b) => b.urgencia - a.urgencia);
      const carga = new Array<number>(k).fill(0);
      const nueva = new Array<number>(n).fill(0);
      for (const { i } of orden) {
        const preferidos = centros
          .map((c, j) => ({ j, d: d2(lugares[i]!, c) }))
          .sort((a, b) => a.d - b.d);
        const libre =
          preferidos.find(p => carga[p.j]! + cargas[i]! <= tope) ??
          preferidos.reduce((a, b) => (carga[a.j]! <= carga[b.j]! ? a : b));
        nueva[i] = libre.j;
        carga[libre.j]! += cargas[i]!;
      }
      const cambio = nueva.some((a, i) => a !== asignacion[i]);
      asignacion = nueva;
      for (let j = 0; j < k; j++) {
        const miembros = lugares.filter((_, i) => asignacion[i] === j);
        if (!miembros.length) continue;
        centros[j] = {
          ...centros[j]!,
          lat: miembros.reduce((s, l) => s + l.lat, 0) / miembros.length,
          lon: miembros.reduce((s, l) => s + l.lon, 0) / miembros.length,
        };
      }
      if (!cambio) break;
    }

    const carga = new Array<number>(k).fill(0);
    asignacion.forEach((j, i) => (carga[j]! += cargas[i]!));
    const desbalance = (Math.max(...carga) - Math.min(...carga)) / (total / k);
    const dispersion =
      lugares.reduce((s, l, i) => s + d2(l, centros[asignacion[i]!]!), 0) / n;
    // La carga manda (en pasos de 5 %); entre parecidas, la zona más compacta.
    const puntaje = Math.round(desbalance * 20) * 1e6 + dispersion;
    if (puntaje < mejorPuntaje) {
      mejorPuntaje = puntaje;
      mejor = asignacion;
    }
  }
  return mejor;
}
