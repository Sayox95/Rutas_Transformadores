import { TOPES_RUTEO, type ModoRuteo } from '@shared/constantes';
import { matrizEstimada } from '@shared/rutas/geo';
import type { ProveedorRuteo } from '@shared/rutas/planificar';
import { ErrorApi } from '@common/http';
import { apiRutas } from '../api';

type Coord = [number, number];
const BLOQUE = 50;

const esperar = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * Proveedor que consulta el motor por la API, en bloques que respetan los
 * topes del servidor. Si el motor no responde o se agota la cuota, estima en
 * línea recta y sigue.
 */
export function proveedorApi(
  alEsperar: (mensaje: string) => void,
): ProveedorRuteo & {
  agotado: () => boolean;
} {
  let agotado = false;

  async function pedir<T>(fn: () => Promise<T>): Promise<T | null> {
    if (agotado) return null;
    for (let intento = 0; intento < 4; intento++) {
      try {
        return await fn();
      } catch (e) {
        if (e instanceof ErrorApi && e.status === 429) {
          if (e.message.includes('minuto')) {
            alEsperar('Esperando al motor de ruteo…');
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
