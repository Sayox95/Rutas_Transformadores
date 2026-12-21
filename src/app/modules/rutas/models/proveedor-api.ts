import { TOPES_RUTEO, type ModoRuteo } from '@shared/constantes';
import { matrizEstimada } from '@shared/rutas/geo';
import type { ProveedorRuteo } from '@shared/rutas/planificar';
import { ErrorApi } from '@common/http';
import { apiRutas } from '../api';

type Coord = [number, number];
const BLOQUE = 50;

const esperar = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Cuántas consultas respondió cada fuente, para el resumen del resultado. */
export interface ResumenConsultas {
  porMotor: Record<string, number>;
  cache: number;
  estimadas: number;
  pausas: number;
}

/**
 * Proveedor que consulta el motor por la API, en bloques que respetan los
 * topes del servidor. Si el motor no responde o se agota la cuota, estima en
 * línea recta y sigue.
 */
export function proveedorApi(
  alEsperar: (mensaje: string) => void,
): ProveedorRuteo & {
  agotado: () => boolean;
  resumen: () => ResumenConsultas;
} {
  let agotado = false;
  const cuenta: ResumenConsultas = {
    porMotor: {},
    cache: 0,
    estimadas: 0,
    pausas: 0,
  };

  async function pedir<T extends { motor: string; cache: boolean }>(
    fn: () => Promise<T>,
  ): Promise<T | null> {
    const r = await intentar(fn);
    if (!r) cuenta.estimadas++;
    else if (r.cache) cuenta.cache++;
    else cuenta.porMotor[r.motor] = (cuenta.porMotor[r.motor] ?? 0) + 1;
    return r;
  }

  async function intentar<T>(fn: () => Promise<T>): Promise<T | null> {
    if (agotado) return null;
    for (let intento = 0; intento < 4; intento++) {
      try {
        return await fn();
      } catch (e) {
        if (e instanceof ErrorApi && e.status === 429) {
          if (e.message.includes('minuto')) {
            cuenta.pausas++;
            alEsperar(
              'Pausa breve por el límite de consultas por minuto; sigue sola…',
            );
            await esperar(20_000);
            continue;
          }
          agotado = true;
        }
        return null;
      }
    }
    return null;
  }

  return {
    agotado: () => agotado,
    resumen: () => cuenta,

    async matriz(modo: ModoRuteo, puntos: Coord[]) {
      const n = puntos.length;
      const estimada = matrizEstimada(puntos, modo);
      const segundos = estimada.segundos.map(f => [...f]);
      const metros = estimada.metros.map(f => [...f]);
      let algunaEstimada = false;
      for (let a = 0; a < n; a += BLOQUE) {
        for (let b = 0; b < n; b += BLOQUE) {
          const filas = puntos.slice(a, a + BLOQUE);
          const cols = puntos.slice(b, b + BLOQUE);
          const mismo = a === b;
          const lista = mismo ? filas : [...filas, ...cols];
          const r = await pedir(() =>
            apiRutas.matriz({
              modo,
              puntos: lista,
              ...(mismo
                ? {}
                : {
                    origenes: filas.map((_, i) => i),
                    destinos: cols.map((_, i) => filas.length + i),
                  }),
            }),
          );
          if (!r) {
            algunaEstimada = true;
            continue;
          }
          for (let i = 0; i < filas.length; i++) {
            for (let j = 0; j < cols.length; j++) {
              const s = r.duraciones[i]?.[j];
              const m = r.distancias[i]?.[j];
              // Sin ruta entre dos puntos: queda la estimación.
              if (s !== null && s !== undefined) segundos[a + i]![b + j] = s;
              if (m !== null && m !== undefined) metros[a + i]![b + j] = m;
            }
          }
        }
      }
      return { segundos, metros, estimada: algunaEstimada };
    },

    async tiempos(modo: ModoRuteo, origenes: Coord[], destinos: Coord[]) {
      const todos = [...origenes, ...destinos];
      const est = matrizEstimada(todos, modo).segundos;
      const segundos = origenes.map((_, i) =>
        destinos.map((_, j) => est[i]![origenes.length + j]!),
      );
      let estimada = false;
      // Orígenes (pocos: las bases) contra bloques de destinos.
      const porBloque = Math.max(
        1,
        Math.min(
          TOPES_RUTEO.puntosPorPedido - origenes.length,
          Math.floor(
            TOPES_RUTEO.celdasPorMatriz / Math.max(1, origenes.length),
          ),
        ),
      );
      for (let b = 0; b < destinos.length; b += porBloque) {
        const cols = destinos.slice(b, b + porBloque);
        const r = await pedir(() =>
          apiRutas.matriz({
            modo,
            puntos: [...origenes, ...cols],
            origenes: origenes.map((_, i) => i),
            destinos: cols.map((_, j) => origenes.length + j),
          }),
        );
        if (!r) {
          estimada = true;
          continue;
        }
        for (let i = 0; i < origenes.length; i++) {
          for (let j = 0; j < cols.length; j++) {
            const s = r.duraciones[i]?.[j];
            if (s !== null && s !== undefined) segundos[i]![b + j] = s;
          }
        }
      }
      return { segundos, estimada };
    },

    async trazado(modo: ModoRuteo, puntos: Coord[]) {
      const tope = TOPES_RUTEO.puntosPorTrazado;
      const geometria: Coord[] = [];
      let estimado = false;
      for (let i = 0; i < puntos.length - 1; i += tope - 1) {
        const tramo = puntos.slice(i, i + tope);
        if (tramo.length < 2) break;
        const r = await pedir(() => apiRutas.trazado({ modo, puntos: tramo }));
        if (r)
          geometria.push(
            ...(geometria.length ? r.geometria.slice(1) : r.geometria),
          );
        else {
          estimado = true;
          geometria.push(...(geometria.length ? tramo.slice(1) : tramo));
        }
      }
      return { geometria, estimado };
    },
  };
}
