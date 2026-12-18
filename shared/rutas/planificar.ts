import type { ModoRuteo } from '../constantes';
import { colorCuadrilla, nombreCuadrilla } from './colores';
import { asignarBases, type Base } from './bases';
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
  /** Bases de salida; cada una con sus cuadrillas si no es automático. */
  bases: Base[];
  /** Calcula las cuadrillas de cada base para terminar en `diasObjetivo`. */
  automatico: boolean;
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
  /** Índice en `Plan.bases`. */
  base: number;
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
  bases: Base[];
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

  avance(42, 'Repartiendo entre bases…');
  const bases = config.bases;
  const baseDe = asignarBases(lugares, bases, config.automatico);

  const gruposPlan: GrupoPlan[] = grupos.map((g, i) => ({
    ...g,
    ordenCaminata: caminatas[i]!.orden,
    caminataMin: caminatas[i]!.minutos,
    servicioMin: servicio[i]!,
    cuadrilla: 0,
    dia: 0,
    llegada: 0,
    salida: 0,
  }));

  const cuadrillas: CuadrillaPlan[] = [];
  const calculadas: string[] = [];
  for (let b = 0; b < bases.length; b++) {
    const base = bases[b]!;
    const indices = lugares.flatMap((_, i) => (baseDe[i] === b ? [i] : []));
    if (!indices.length) {
      if (bases.length > 1 && (config.automatico || base.cuadrillas > 0))
        avisos.add(`${base.nombre}: ningún punto le quedó cerca.`);
      continue;
    }
    const coordBase: Coord = [base.lat, base.lon];
    const sub = indices.map(i => lugares[i]!);
    let k = Math.max(1, Math.min(base.cuadrillas, indices.length));
    if (config.automatico) {
      avance(
        44 + Math.round((b / bases.length) * 4),
        `Calculando cuadrillas de ${base.nombre}…`,
      );
      k = cuadrillasNecesarias(
        sub,
        indices.map(i => servicio[i]!),
        coordBase,
        config,
      );
      calculadas.push(bases.length > 1 ? `${k} en ${base.nombre}` : String(k));
    }

    const asignacion = repartir(sub, k);
    for (let c = 0; c < k; c++) {
      const miembros = indices.filter((_, j) => asignacion[j] === c);
      if (!miembros.length) continue;
      avance(
        48 + Math.round(((b + c / k) / bases.length) * 40),
        `Ordenando la ruta de ${nombreCuadrilla(cuadrillas.length)}…`,
      );
      cuadrillas.push(
        await armarCuadrilla(
          cuadrillas.length,
          b,
          coordBase,
          miembros,
          lugares,
          servicio,
          gruposPlan,
          nSumas,
          config,
          proveedor,
          avisos,
        ),
      );
    }
  }
  // Con cuadrillas fijas, avisar si una base termina mucho después que otra.
  if (!config.automatico && bases.length > 1) {
    const diasDe = bases
      .map((b, bi) => ({
        nombre: b.nombre,
        dias: Math.max(
          0,
          ...cuadrillas.filter(c => c.base === bi).map(c => c.dias.length),
        ),
      }))
      .filter(d => d.dias > 0);
    const mas = diasDe.reduce((a, d) => (d.dias > a.dias ? d : a), diasDe[0]!);
    const menos = diasDe.reduce(
      (a, d) => (d.dias < a.dias ? d : a),
      diasDe[0]!,
    );
    if (diasDe.length > 1 && mas.dias - menos.dias >= 2) {
      avisos.add(
        `${mas.nombre} termina en ${mas.dias} días y ${menos.nombre} en ${menos.dias}: para equilibrar, pase cuadrillas de ${menos.nombre} a ${mas.nombre}.`,
      );
    }
  }
  if (config.automatico && calculadas.length) {
    const total = cuadrillas.length;
    avisos.add(
      `Se calcularon ${bases.length > 1 ? `${total} cuadrilla${total === 1 ? '' : 's'} (${calculadas.join(', ')})` : `${total} cuadrilla${total === 1 ? '' : 's'}`} para terminar en ${config.diasObjetivo} día${config.diasObjetivo === 1 ? '' : 's'}.`,
    );
  }

  avance(100, 'Listo');
  return {
    bases,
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

/** Ordena la ruta de una cuadrilla, arma su cronograma y su trazado. */
async function armarCuadrilla(
  indice: number,
  base: number,
  coordBase: Coord,
  miembros: number[],
  lugares: { lat: number; lon: number }[],
  servicio: number[],
  gruposPlan: GrupoPlan[],
  nSumas: number,
  config: ConfigPlan,
  proveedor: ProveedorRuteo,
  avisos: Set<string>,
): Promise<CuadrillaPlan> {
  const coords: Coord[] = [
    coordBase,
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
  const orden = recorrido.slice(1, -1).map(l => miembros[l - 1]!);
  const lugarDe: number[] = [];
  miembros.forEach((g, l) => (lugarDe[g] = l + 1));
  const dias = armarCronograma(orden, lugarDe, viaje, servicio, config.jornada);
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
      g.cuadrilla = indice;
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
  for (const d of dias) {
    const secuencia: Coord[] = [
      coordBase,
      ...d.paradas.map(p => coords[lugarDe[p.grupo]!]!),
      coordBase,
    ];
    if (!config.trazados) {
      trazados.push(secuencia);
      continue;
    }
    const t = await proveedor.trazado('vehiculo', secuencia);
    if (t.estimado) avisos.add('Algunos trazados se muestran en línea recta.');
    trazados.push(t.geometria);
  }

  return {
    indice,
    base,
    nombre: nombreCuadrilla(indice),
    color: colorCuadrilla(indice),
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
