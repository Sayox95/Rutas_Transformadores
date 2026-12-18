import { aMinutos, diaDeTrabajo } from './fechas';

export interface ConfigJornada {
  /** «HH:MM» */
  inicio: string;
  fin: string;
  almuerzo: { activo: boolean; inicio: string; minutos: number };
  /** YYYY-MM-DD del primer día. */
  fechaInicio: string;
  sinFinDeSemana: boolean;
}

export interface Parada {
  /** Índice del grupo en la lista general. */
  grupo: number;
  viajeMin: number;
  llegada: number;
  salida: number;
}

export interface Dia {
  numero: number;
  fecha: string;
  etiqueta: string;
  salida: number;
  paradas: Parada[];
  almuerzo: { inicio: number; fin: number } | null;
  /** Minuto en que vuelve a la base. */
  regreso: number;
  /** El trabajo no cupo en la jornada (un grupo más largo que el día). */
  excede: boolean;
}

/**
 * Arma los días de una cuadrilla siguiendo el orden de su recorrido. Cada día
 * sale de la base, visita grupos mientras quepa el regreso dentro de la
 * jornada y vuelve. El almuerzo se toma al pasar su hora, entre dos grupos.
 *
 * `viaje[a][b]` son minutos entre lugares (0 = base); `servicio[g]` los minutos
 * de trabajo en el grupo g; `lugarDe[g]` el lugar del grupo en `viaje`.
 */
export function armarCronograma(
  orden: number[],
  lugarDe: number[],
  viaje: number[][],
  servicio: number[],
  config: ConfigJornada,
): Dia[] {
  const inicio = aMinutos(config.inicio);
  const fin = aMinutos(config.fin);
  const almIni = aMinutos(config.almuerzo.inicio);
  const almMin = config.almuerzo.activo ? config.almuerzo.minutos : 0;
  const dias: Dia[] = [];
  let i = 0;
  while (i < orden.length) {
    const { fecha, etiqueta } = diaDeTrabajo(
      config.fechaInicio,
      dias.length,
      config.sinFinDeSemana,
    );
    const dia: Dia = {
      numero: dias.length + 1,
      fecha,
      etiqueta,
      salida: inicio,
      paradas: [],
      almuerzo: null,
      regreso: inicio,
      excede: false,
    };
    let t = inicio;
    let lugar = 0;
    while (i < orden.length) {
      const g = orden[i]!;
      const destino = lugarDe[g]!;
      const pendiente = almMin > 0 && !dia.almuerzo;
      let almuerzo: Dia['almuerzo'] = null;
      let desde = t;
      // El almuerzo se toma donde caiga su hora: antes de salir, al llegar o
      // a media labor en el grupo (que se alarga lo que dure).
      if (pendiente && t >= almIni) {
        almuerzo = { inicio: t, fin: t + almMin };
        desde = t + almMin;
      }
      const ida = viaje[lugar]![destino]!;
      let llegada = desde + ida;
      if (pendiente && !almuerzo && llegada >= almIni) {
        almuerzo = { inicio: llegada, fin: llegada + almMin };
        llegada += almMin;
      }
      let salida = llegada + servicio[g]!;
      if (pendiente && !almuerzo && salida > almIni) {
        almuerzo = { inicio: almIni, fin: almIni + almMin };
        salida += almMin;
      }
      const vuelta = viaje[destino]![0]!;
      const almuerzoPendiente =
        pendiente && !almuerzo && salida + vuelta > almIni ? almMin : 0;
      const cabe = salida + vuelta + almuerzoPendiente <= fin;
      if (!cabe && dia.paradas.length) break;
      if (almuerzo) dia.almuerzo = almuerzo;
      dia.paradas.push({ grupo: g, viajeMin: ida, llegada, salida });
      if (!cabe) dia.excede = true;
      t = salida;
      lugar = destino;
      i++;
    }
    dia.regreso = t + viaje[lugar]![0]!;
    dias.push(dia);
  }
  return dias;
}
