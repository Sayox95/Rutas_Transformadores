import { useMemo } from 'react';
import {
  asignarRol,
  columnaQueOcupa,
  ROLES_COLUMNA,
  type Mapeo,
  type RolColumna,
} from '@shared/rutas/columnas';
import type { Celda } from '@shared/rutas/leer-csv';
import { aTexto } from '@shared/rutas/numeros';
import type { ErrorFila } from '@shared/rutas/puntos';
import { tonos } from '@common/tonos';

interface Props {
  encabezados: string[];
  filas: Celda[][];
  mapeo: Mapeo;
  alCambiar: (m: Mapeo) => void;
  valorPrincipal: string;
  alCambiarPrincipal: (v: string) => void;
  errores: ErrorFila[];
  totalPuntos: number;
}

const MUESTRA = 4;

/**
 * Una tarjeta por columna: arriba el selector de rol, debajo el título y
 * algunos valores. Un rol único ya usado aparece deshabilitado con la columna
 * que lo tiene; Sumar, Mostrar e Ignorar se repiten.
 */
export function PasoColumnas({
  encabezados,
  filas,
  mapeo,
  alCambiar,
  valorPrincipal,
  alCambiarPrincipal,
  errores,
  totalPuntos,
}: Props) {
  const iTipo = mapeo.findIndex(d => d.rol === 'tipo');
  const valoresTipo = useMemo(() => {
    if (iTipo < 0) return [];
    const cuenta = new Map<string, number>();
    for (const f of filas) {
      const v = aTexto(f[iTipo] ?? null);
      if (v) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
    }
    return [...cuenta].sort((a, b) => a[1] - b[1]).slice(0, 50);
  }, [filas, iTipo]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {encabezados.map((titulo, i) => {
          const def = mapeo[i]!;
          const usado = def.rol !== 'ignorar';
          return (
            <div
              key={i}
              className={`animar-aparecer rounded-xl border bg-white p-3 ${
                usado
                  ? 'border-teal-500 ring-1 ring-teal-100'
                  : 'border-slate-200'
              }`}
            >
              <select
                aria-label={`Rol de ${titulo}`}
                value={def.rol}
                onChange={e =>
                  alCambiar(asignarRol(mapeo, i, e.target.value as RolColumna))
                }
                className={`w-full rounded-lg border px-2 py-1.5 text-sm font-medium outline-none focus:ring-2 focus:ring-teal-100 ${
                  usado
                    ? 'border-teal-600 bg-teal-50 text-teal-900'
                    : 'border-slate-300'
                }`}
              >
                {ROLES_COLUMNA.map(r => {
                  const ocupa = columnaQueOcupa(mapeo, r.codigo, i);
                  return (
                    <option
                      key={r.codigo}
                      value={r.codigo}
                      disabled={ocupa !== null}
                    >
                      {r.nombre}
                      {ocupa !== null ? ` · en ${encabezados[ocupa]}` : ''}
                    </option>
                  );
                })}
              </select>
              {def.rol === 'sumar' && (
                <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                  <span>Suma tiempo:</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    inputMode="decimal"
                    value={def.minutosPorUnidad ?? 0}
                    onChange={e =>
                      alCambiar(
                        mapeo.map((d, j) =>
                          j === i
                            ? {
                                ...d,
                                minutosPorUnidad: Math.max(
                                  0,
                                  Number(e.target.value) || 0,
                                ),
                              }
                            : d,
                        ),
                      )
                    }
                    className="w-16 rounded border border-slate-300 px-1 py-0.5 text-right"
                  />
                  <span>min por unidad</span>
                </label>
              )}
              <div
                className="mt-2 truncate text-sm font-semibold"
                title={titulo}
              >
                {titulo}
              </div>
              <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
                {filas.slice(0, MUESTRA).map((f, k) => (
                  <li key={k} className="truncate">
                    {aTexto(f[i] ?? null) || (
                      <span className="italic text-slate-300">vacío</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {iTipo >= 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
          <label className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Punto principal del grupo:</span>
            <select
              value={valorPrincipal}
              onChange={e => alCambiarPrincipal(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1"
            >
              <option value="">Elija el valor de {encabezados[iTipo]}</option>
              {valoresTipo.map(([v, n]) => (
                <option key={v} value={v}>
                  {v} ({n})
                </option>
              ))}
            </select>
          </label>
          <p className="mt-1 text-xs text-slate-500">
            Ahí estaciona el vehículo; el resto se recorre a pie.
          </p>
        </div>
      )}

      <div className="text-sm text-slate-600">
        {totalPuntos.toLocaleString('es-HN')} punto
        {totalPuntos === 1 ? '' : 's'} listo{totalPuntos === 1 ? '' : 's'}
        {errores.length === 1 && ' · 1 fila se excluirá'}
        {errores.length > 1 && ` · ${errores.length} filas se excluirán`}
      </div>
      {errores.length > 0 && (
        <details className={`rounded-xl px-3 py-2 text-sm ${tonos.aviso}`}>
          <summary className="cursor-pointer">Ver filas con problemas</summary>
          <ul className="mt-2 max-h-48 space-y-0.5 overflow-y-auto text-xs">
            {errores.slice(0, 300).map(e => (
              <li key={e.fila}>
                Fila {e.fila + 1}: {e.mensaje}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
