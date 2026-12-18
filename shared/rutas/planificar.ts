import type { ModoRuteo } from '../constantes';
import { colorCuadrilla, nombreCuadrilla } from './colores';
import { armarCronograma, type ConfigJornada, type Dia } from './cronograma';
import { matrizEstimada } from './geo';
import { construirGrupos, minutosServicio, type Grupo } from './grupos';
import { costo, recorridoCerrado, repartir } from './optimizar';
import type { Punto } from './puntos';

type Coord = [number, number];

/** De dónde salen tiempos y trazados: el motor (por la API) o la estimación. */
export interface ProveedorRuteo {
  matriz(
    modo: ModoRuteo,
    puntos: Coord[],
  ): Promise<{ segundos: number[][]; metros: number[][]; estimada: boolean }>;
  trazado(
    modo: ModoRuteo,
    puntos: Coord[],
  ): Promise<{ geometria: Coord[]; estimado: boolean }>;
}

/** Proveedor sin motor: línea recta por un factor de rodeo. */
export const proveedorEstimado: ProveedorRuteo = {
  async matriz(modo, puntos) {
    return { ...matrizEstimada(puntos, modo), estimada: true };
  },
  async trazado(_modo, puntos) {
    return { geometria: puntos, estimado: true };
  },
};

export interface ConfigPlan {
  base: { lat: number; lon: number };
  /** Número fijo de cuadrillas, o 0 para calcularlo con `diasObjetivo`. */
  cuadrillas: number;
  diasObjetivo: number;
  maxCuadrillas: number;
  valorPrincipal: string;
  minutosPorGrupo: number;
  minutosPorPunto: number;
  /** Minutos por unidad de cada columna «Sumar». */
  minutosPorUnidad: number[];
  factorTrafico: number;
  caminataConMotor: boolean;
  trazados: boolean;
  jornada: ConfigJornada;
}

export interface GrupoPlan extends Grupo {
  /** Orden de visita a pie: índices en `puntos`, sale y vuelve al principal. */
  ordenCaminata: number[];
  caminataMin: number;
  servicioMin: number;
  cuadrilla: number;
  dia: number;
  llegada: number;
  salida: number;
}

export interface CuadrillaPlan {
  indice: number;
  nombre: string;
  color: string;
  /** Grupos en orden de visita. */
  grupos: number[];
  dias: Dia[];
  sumas: number[];
  puntos: number;
  minutosServicio: number;
  minutosViaje: number;
  kmVehiculo: number;
  /** Trazado por día: [lat, lon]. */
  trazados: Coord[][];
}

export interface Plan {
  grupos: GrupoPlan[];
  cuadrillas: CuadrillaPlan[];
  sumas: number[];
  dias: number;
  avisos: string[];
}

export type Avance = (porcentaje: number, mensaje: string) => void;

const sumarVectores = (vs: number[][], n: number) =>
  Array.from({ length: n }, (_, i) => vs.reduce((s, v) => s + (v[i] ?? 0), 0));

/**
 * Genera el plan completo: grupos y su caminata, reparto entre cuadrillas,
 * orden de cada ruta, cronograma por días y trazados.
 */
export async function generarPlan(
  puntos: Punto[],
  config: ConfigPlan,
  proveedor: ProveedorRuteo,
  avance: Avance = () => {},
): Promise<Plan> {
  const avisos = new Set<string>();
  const base: Coord = [config.base.lat, config.base.lon];
  const nSumas = puntos[0]?.sumas.length ?? 0;

  avance(5, 'Agrupando puntos…');
  const grupos = construirGrupos(puntos, config.valorPrincipal);

  // Caminata dentro de cada grupo.
  const caminatas: { orden: number[]; minutos: number }[] = [];
  for (let gi = 0; gi < grupos.length; gi++) {
    const g = grupos[gi]!;
    if (gi % 10 === 0) {
      avance(
        5 + Math.round((gi / grupos.length) * 35),
        `Caminata en grupos ${gi + 1} de ${grupos.length}…`,
      );
    }
    if (g.puntos.length < 2) {
      caminatas.push({ orden: [0], minutos: 0 });
      continue;
    }
    const coords = g.puntos.map(p => [p.lat, p.lon] as Coord);
    const usarMotor = config.caminataConMotor && coords.length <= 100;
    const m = await (usarMotor ? proveedor : proveedorEstimado).matriz(
      'a_pie',
      coords,
    );
    if (m.estimada && usarMotor)
      avisos.add('Algunas caminatas se estimaron en línea recta.');
    const orden = recorridoCerrado(
      m.segundos,
      g.principal,
      g.puntos.map((_, i) => i),
    );
    caminatas.push({ orden, minutos: costo(m.segundos, orden) / 60 });
  }

  const servicio = grupos.map(
    (g, i) => minutosServicio(g, config) + caminatas[i]!.minutos,
  );
  const lugares = grupos.map((g, i) => ({
    lat: g.puntos[g.principal]!.lat,
    lon: g.puntos[g.principal]!.lon,
    carga: servicio[i]!,
  }));

  // Cuántas cuadrillas.
  let k = Math.max(1, Math.min(config.cuadrillas, grupos.length));
  if (!config.cuadrillas) {
    avance(42, 'Calculando cuántas cuadrillas hacen falta…');
    k = cuadrillasNecesarias(lugares, servicio, base, config);
    avisos.add(
      `Se calcularon ${k} cuadrilla${k === 1 ? '' : 's'} para terminar en ${config.diasObjetivo} día${config.diasObjetivo === 1 ? '' : 's'}.`,
    );
  }

  avance(45, 'Repartiendo entre cuadrillas…');
  const asignacion = repartir(lugares, k);

  const gruposPlan: GrupoPlan[] = grupos.map((g, i) => ({
    ...g,
    ordenCaminata: caminatas[i]!.orden,
    caminataMin: caminatas[i]!.minutos,
    servicioMin: servicio[i]!,
    cuadrilla: asignacion[i]!,
    dia: 0,
    llegada: 0,
    salida: 0,
  }));

  const cuadrillas: CuadrillaPlan[] = [];
  for (let c = 0; c < k; c++) {
    const miembros = gruposPlan.flatMap((_, i) =>
      asignacion[i] === c ? [i] : [],
    );
    if (!miembros.length) continue;
    avance(
      48 + Math.round((c / k) * 40),
      `Ordenando la ruta de ${nombreCuadrilla(cuadrillas.length)}…`,
    );
    const coords: Coord[] = [
      base,
      ...miembros.map(i => [lugares[i]!.lat, lugares[i]!.lon] as Coord),
    ];
    const m = await proveedor.matriz('vehiculo', coords);
    if (m.estimada)
      avisos.add('Algunos viajes en vehículo se estimaron en línea recta.');
    const viaje = m.segundos.map(f =>
      f.map(s => (s / 60) * config.factorTrafico),
    );
    const recorrido = recorridoCerrado(
      viaje,
      0,
      coords.map((_, i) => i),
    );
    const ordenLocal = recorrido.slice(1, -1);
    const orden = ordenLocal.map(l => miembros[l - 1]!);
    const lugarDe: number[] = [];
    miembros.forEach((g, l) => (lugarDe[g] = l + 1));
    const dias = armarCronograma(
      orden,
      lugarDe,
      viaje,
      servicio,
      config.jornada,
    );
    if (dias.some(d => d.excede)) {
      avisos.add(
        'Hay grupos que no caben en una jornada: revise el horario o los tiempos.',
      );
    }

    let metros = 0;
    let minutosViaje = 0;
    for (const d of dias) {
      let prev = 0;
      for (const p of d.paradas) {
        const g = gruposPlan[p.grupo]!;
        g.dia = d.numero;
        g.llegada = p.llegada;
        g.salida = p.salida;
        metros += m.metros[prev]![lugarDe[p.grupo]!]!;
        minutosViaje += p.viajeMin;
        prev = lugarDe[p.grupo]!;
      }
      metros += m.metros[prev]![0]!;
      minutosViaje += viaje[prev]![0]!;
    }

    const trazados: Coord[][] = [];
    if (config.trazados) {
      for (const d of dias) {
        const secuencia: Coord[] = [
          base,
          ...d.paradas.map(p => coords[lugarDe[p.grupo]!]!),
          base,
        ];
        const t = await proveedor.trazado('vehiculo', secuencia);
        if (t.estimado)
          avisos.add('Algunos trazados se muestran en línea recta.');
        trazados.push(t.geometria);
      }
    } else {
      for (const d of dias) {
        trazados.push([
          base,
          ...d.paradas.map(p => coords[lugarDe[p.grupo]!]!),
          base,
        ]);
      }
    }

    cuadrillas.push({
      indice: cuadrillas.length,
      nombre: nombreCuadrilla(cuadrillas.length),
      color: colorCuadrilla(cuadrillas.length),
      grupos: orden,
      dias,
      sumas: sumarVectores(
        orden.map(g => gruposPlan[g]!.sumas),
        nSumas,
      ),
      puntos: orden.reduce((s, g) => s + gruposPlan[g]!.puntos.length, 0),
      minutosServicio: orden.reduce((s, g) => s + servicio[g]!, 0),
      minutosViaje,
      kmVehiculo: metros / 1000,
      trazados,
    });
  }
  // La cuadrilla del grupo pasa a ser su posición final (sin huecos).
  const final = new Map<number, number>();
  let n = 0;
  for (let c = 0; c < k; c++) {
    if (asignacion.includes(c)) final.set(c, n++);
  }
  gruposPlan.forEach(g => (g.cuadrilla = final.get(g.cuadrilla) ?? 0));

  avance(100, 'Listo');
  return {
    grupos: gruposPlan,
    cuadrillas,
    sumas: sumarVectores(
      gruposPlan.map(g => g.sumas),
      nSumas,
    ),
    dias: Math.max(0, ...cuadrillas.map(c => c.dias.length)),
    avisos: [...avisos],
  };
}

/**
 * Menor número de cuadrillas que termina en los días pedidos, con tiempos
 * estimados en línea recta (rápido, sin consultar al motor).
 */
function cuadrillasNecesarias(
  lugares: { lat: number; lon: number; carga: number }[],
  servicio: number[],
  base: Coord,
  config: ConfigPlan,
): number {
  const maximo = Math.max(1, Math.min(config.maxCuadrillas, lugares.length));
  for (let k = 1; k <= maximo; k++) {
    const asignacion = repartir(lugares, k, 4);
    let peor = 0;
    for (let c = 0; c < k; c++) {
      const miembros = lugares.flatMap((_, i) =>
        asignacion[i] === c ? [i] : [],
      );
      if (!miembros.length) continue;
      const coords: Coord[] = [
        base,
        ...miembros.map(i => [lugares[i]!.lat, lugares[i]!.lon] as Coord),
      ];
      const viaje = matrizEstimada(coords, 'vehiculo').segundos.map(f =>
        f.map(s => (s / 60) * config.factorTrafico),
      );
      const orden = recorridoCerrado(
        viaje,
        0,
        coords.map((_, i) => i),
      )
        .slice(1, -1)
        .map(l => miembros[l - 1]!);
      const lugarDe: number[] = [];
      miembros.forEach((g, l) => (lugarDe[g] = l + 1));
      peor = Math.max(
        peor,
        armarCronograma(orden, lugarDe, viaje, servicio, config.jornada).length,
      );
      if (peor > config.diasObjetivo) break;
    }
    if (peor <= config.diasObjetivo) return k;
  }
  return maximo;
}
