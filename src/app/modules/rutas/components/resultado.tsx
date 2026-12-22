import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Dia } from '@shared/rutas/cronograma';
import { aHora } from '@shared/rutas/fechas';
import type { CambioPlan, Plan } from '@shared/rutas/planificar';
import type { Medicion } from '../hooks/useGenerarRutas';
import { duracion, numero } from '@common/formato';
import { tonos } from '@common/tonos';
import { useAvisos } from '@components/avisos';
import { Boton } from '@components/boton';
import { Esqueleto } from '@components/esqueleto';
import {
  IconoAjustes,
  IconoArchivo,
  IconoDescargar,
  IconoDeshacer,
  IconoLapiz,
} from '@components/iconos';
import {
  exportarCsv,
  exportarExcel,
  type Encabezados,
} from '../models/exportar';

/** Antes de qué parada va el almuerzo (o al final). -1 si no hubo. */
function indiceAlmuerzo(d: Dia): number {
  if (!d.almuerzo) return -1;
  const i = d.paradas.findIndex(p => p.llegada >= d.almuerzo!.inicio);
  return i === -1 ? d.paradas.length : i;
}

const Mapa = lazy(() => import('./mapa').then(m => ({ default: m.Mapa })));

interface Props {
  plan: Plan;
  encabezados: Encabezados;
  archivo: string;
  alVolver: () => void;
  alNuevo: () => void;
  /** Quitar o mover paradas; recalcula las cuadrillas afectadas. */
  alEditar?: (cambio: CambioPlan) => Promise<void>;
  alDeshacer?: () => void;
  recalculando?: boolean;
  /** Tiempo y fuentes de la última generación. */
  medicion?: Medicion | null;
  /** Vuelve a pedir al motor las cuadrillas que quedaron en línea recta. */
  alReintentar?: () => void;
  /** Lo que pasa durante el recálculo (p. ej., esperando al motor). */
  mensajeRecalculo?: string | null;
}

/** «A, B, C y 4 más» */
function listaCorta(nombres: string[], tope = 8): string {
  const cortos = nombres.map(n => n.replace('Cuadrilla ', ''));
  if (cortos.length <= tope) return cortos.join(', ');
  return `${cortos.slice(0, tope).join(', ')} y ${cortos.length - tope} más`;
}

const NOMBRE_MOTOR: Record<string, string> = {
  openrouteservice: 'openrouteservice',
  osrm: 'OSRM (respaldo)',
};

/** «Generado en 4:12 · 180 openrouteservice, 16 OSRM (respaldo)…» */
function textoMedicion(m: Medicion): string {
  const partes = [
    ...Object.entries(m.porMotor).map(
      ([motor, n]) => `${n} ${NOMBRE_MOTOR[motor] ?? motor}`,
    ),
    m.cache ? `${m.cache} de la caché` : '',
    m.estimadas ? `${m.estimadas} en línea recta` : '',
  ].filter(Boolean);
  const reloj = `${Math.floor(m.segundos / 60)}:${String(m.segundos % 60).padStart(2, '0')}`;
  return `Generado en ${reloj}${partes.length ? ` · consultas: ${partes.join(', ')}` : ''}${
    m.pausas
      ? ` · ${m.pausas} pausa${m.pausas === 1 ? '' : 's'} por el límite por minuto`
      : ''
  }.`;
}

/** Resultado: totales, mapa, rutas por cuadrilla y cronograma por día. */
export function Resultado({
  plan,
  encabezados,
  archivo,
  alVolver,
  alNuevo,
  alEditar,
  alDeshacer,
  recalculando = false,
  medicion,
  alReintentar,
  mensajeRecalculo,
}: Props) {
  const avisar = useAvisos();
  const [editando, setEditando] = useState(false);
  const [dibujando, setDibujando] = useState(false);
  const [seleccion, setSeleccion] = useState<Set<number>>(() => new Set());
  const alternarSeleccion = useCallback(
    (g: number) =>
      setSeleccion(s => {
        const n = new Set(s);
        if (n.has(g)) n.delete(g);
        else n.add(g);
        return n;
      }),
    [],
  );
  const agregarSeleccion = useCallback(
    (gs: number[]) => setSeleccion(s => new Set([...s, ...gs])),
    [],
  );
  const aplicar = async (cambio: CambioPlan) => {
    if (!alEditar) return;
    try {
      await alEditar(cambio);
      setSeleccion(new Set());
    } catch {
      avisar('No se pudo recalcular', 'error');
    }
  };
  const quitados = plan.grupos.filter(g => g.quitado);
  const conTiempos = plan.cuadrillas.filter(c => c.tiemposEstimados);
  const soloTrazo = plan.cuadrillas.filter(
    c => !c.tiemposEstimados && c.trazadoEstimado,
  );
  const reintentables = conTiempos.length + soloTrazo.length;
  const puntosQuitados = quitados.reduce((s, g) => s + g.puntos.length, 0);
  const [visibles, setVisibles] = useState(
    () => new Set(plan.cuadrillas.map(c => c.indice)),
  );
  const [dia, setDia] = useState<number | null>(null);
  const [abierta, setAbierta] = useState<number | null>(
    plan.cuadrillas.length === 1 ? 0 : null,
  );
  const [exportando, setExportando] = useState(false);
  const titulosSumar = useMemo(() => encabezados.sumar, [encabezados]);

  const alternar = (i: number) =>
    setVisibles(v => {
      const n = new Set(v);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const excel = async () => {
    setExportando(true);
    try {
      await exportarExcel(plan, encabezados, archivo);
    } catch {
      avisar('No se pudo crear el Excel', 'error');
    } finally {
      setExportando(false);
    }
  };

  const totalPuntos = plan.cuadrillas.reduce((s, c) => s + c.puntos, 0);
  const tarjetas = [
    { valor: plan.cuadrillas.length, etiqueta: 'Cuadrillas' },
    { valor: plan.dias, etiqueta: plan.dias === 1 ? 'Día' : 'Días' },
    { valor: plan.grupos.length - quitados.length, etiqueta: 'Paradas' },
    { valor: totalPuntos, etiqueta: 'Puntos' },
    ...encabezados.sumar.map((t, i) => ({
      valor: plan.sumas[i] ?? 0,
      etiqueta: t,
    })),
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {tarjetas.map(t => (
          <div
            key={t.etiqueta}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2"
          >
            <div className="text-xl font-semibold tabular-nums">
              {numero(t.valor)}
            </div>
            <div className="truncate text-xs text-slate-500" title={t.etiqueta}>
              {t.etiqueta}
            </div>
          </div>
        ))}
      </div>

      {(conTiempos.length > 0 ||
        plan.basesEstimadas ||
        plan.caminatasEstimadas) && (
        <div
          role="alert"
          className={`animar-aparecer space-y-2 rounded-xl border border-red-200 px-3 py-2.5 text-sm ${tonos.error}`}
        >
          <p className="font-semibold">
            El motor de ruteo no respondió en todo el cálculo
          </p>
          <ul className="list-disc space-y-0.5 pl-5">
            {conTiempos.length > 0 && (
              <li>
                {conTiempos.length === 1
                  ? `La cuadrilla ${listaCorta(conTiempos.map(c => c.nombre))} tiene`
                  : `Las cuadrillas ${listaCorta(conTiempos.map(c => c.nombre))} tienen`}{' '}
                el orden y los horarios calculados en línea recta: pueden no ser
                reales (por ejemplo, si hay un cerro o un río de por medio).
              </li>
            )}
            {plan.basesEstimadas && (
              <li>El reparto entre bases se hizo en línea recta.</li>
            )}
            {plan.caminatasEstimadas && (
              <li>Algunas caminatas de grupo se ordenaron en línea recta.</li>
            )}
          </ul>
          {(plan.basesEstimadas || plan.caminatasEstimadas) && (
            <p className="text-xs">
              Para corregir el reparto entre bases o las caminatas, use
              Configuración → Generar de nuevo: lo que ya respondió el motor
              sale de la caché.
            </p>
          )}
          {alReintentar && reintentables > 0 && !editando && (
            <Boton
              variante="peligro"
              onClick={alReintentar}
              disabled={recalculando}
            >
              Reintentar con el motor
            </Boton>
          )}
        </div>
      )}

      {conTiempos.length === 0 &&
        soloTrazo.length > 0 &&
        !plan.basesEstimadas &&
        !plan.caminatasEstimadas && (
          <div
            className={`animar-aparecer flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-3 py-2 text-sm ${tonos.aviso}`}
          >
            <span className="min-w-0 flex-1">
              El dibujo en el mapa de{' '}
              {soloTrazo.length === 1 ? 'la cuadrilla' : 'las cuadrillas'}{' '}
              {listaCorta(soloTrazo.map(c => c.nombre))} va en línea recta. El
              orden y los horarios sí son por calle.
            </span>
            {alReintentar && !editando && (
              <Boton onClick={alReintentar} disabled={recalculando}>
                Reintentar
              </Boton>
            )}
          </div>
        )}

      {plan.avisos.length > 0 && (
        <ul
          className={`space-y-0.5 rounded-xl px-3 py-2 text-sm ${tonos.aviso}`}
        >
          {plan.avisos.map(a => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      {/* PC: a la izquierda, editar (y deshacer al lado); a la derecha,
          salir del resultado y descargar, con Excel como acción principal.
          Teléfono: Excel primero y a todo el ancho. */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        {alEditar && !editando && (
          <Boton
            className="order-2 sm:order-1"
            onClick={() => setEditando(true)}
          >
            <IconoLapiz />
            Editar en el mapa
          </Boton>
        )}
        {alDeshacer && !editando && (
          <Boton
            className="animar-aparecer order-3 sm:order-2"
            onClick={alDeshacer}
            disabled={recalculando}
          >
            <IconoDeshacer />
            Deshacer
          </Boton>
        )}
        <span className="hidden sm:order-3 sm:block sm:flex-1" />
        <Boton className="order-5 sm:order-4" onClick={alVolver}>
          <IconoAjustes />
          Configuración
        </Boton>
        <Boton className="order-6 sm:order-5" onClick={alNuevo}>
          <IconoArchivo />
          Otro archivo
        </Boton>
        <Boton
          className="order-4 sm:order-6"
          onClick={() => exportarCsv(plan, encabezados, archivo)}
          disabled={editando}
        >
          <IconoDescargar />
          CSV
        </Boton>
        <Boton
          variante="primario"
          className="order-1 col-span-2 sm:order-7"
          ocupado={exportando}
          disabled={editando}
          onClick={excel}
        >
          {!exportando && <IconoDescargar />}
          Descargar Excel
        </Boton>
      </div>

      {puntosQuitados > 0 && !editando && (
        <p className="animar-aparecer text-xs text-slate-500">
          {puntosQuitados} punto{puntosQuitados === 1 ? '' : 's'} quitado
          {puntosQuitados === 1 ? '' : 's'} en el mapa: no se descargan.
        </p>
      )}

      {alEditar && editando && (
        <div className="animar-aparecer flex flex-wrap items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/60 px-3 py-2 text-sm">
          <>
            <span className="flex w-full items-center gap-1.5 text-xs font-medium text-teal-800 sm:w-auto">
              <IconoLapiz />
              Editando: toque paradas o dibuje un área.
            </span>
            <Boton
              onClick={() => setDibujando(true)}
              disabled={dibujando || recalculando}
            >
              Dibujar área
            </Boton>
            <span className="font-medium tabular-nums">
              {seleccion.size} elegida{seleccion.size === 1 ? '' : 's'}
            </span>
            {seleccion.size > 0 && (
              <>
                <select
                  value=""
                  disabled={recalculando}
                  className="animar-aparecer rounded-lg border border-slate-300 px-2 py-2"
                  onChange={e =>
                    e.target.value &&
                    aplicar({
                      tipo: 'mover',
                      grupos: [...seleccion],
                      cuadrilla: Number(e.target.value),
                    })
                  }
                  aria-label="Pasar a cuadrilla"
                >
                  <option value="">Pasar a…</option>
                  {plan.cuadrillas.map(c => (
                    <option key={c.indice} value={c.indice}>
                      {c.nombre}
                      {plan.bases.length > 1
                        ? ` · ${plan.bases[c.base]?.nombre}`
                        : ''}
                    </option>
                  ))}
                </select>
                <Boton
                  variante="peligro"
                  className="animar-aparecer"
                  disabled={recalculando}
                  onClick={() =>
                    aplicar({ tipo: 'quitar', grupos: [...seleccion] })
                  }
                >
                  Quitar
                </Boton>
                <button
                  type="button"
                  className="animar-aparecer text-slate-600 hover:underline"
                  onClick={() => setSeleccion(new Set())}
                >
                  Limpiar
                </button>
              </>
            )}
            <span className="flex gap-2 sm:ml-auto">
              {alDeshacer && (
                <Boton onClick={alDeshacer} disabled={recalculando}>
                  <IconoDeshacer />
                  Deshacer
                </Boton>
              )}
              <Boton
                variante="primario"
                disabled={recalculando}
                onClick={() => {
                  setEditando(false);
                  setDibujando(false);
                  setSeleccion(new Set());
                }}
              >
                Listo
              </Boton>
            </span>
          </>
        </div>
      )}

      {/* Mientras se recalcula, nada se puede tocar (en <body>: cubre toda la ventana). */}
      {recalculando &&
        createPortal(
          <div
            className="animar-aparecer fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px]"
            role="alertdialog"
            aria-modal="true"
            aria-busy="true"
            aria-label="Recalculando rutas"
          >
            <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 shadow-xl">
              <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-teal-600 border-t-transparent motion-reduce:animate-none" />
              <span className="text-sm font-medium text-slate-700">
                Recalculando rutas…
                {mensajeRecalculo && (
                  <span className="block text-xs font-normal text-slate-500">
                    {mensajeRecalculo}
                  </span>
                )}
              </span>
            </div>
          </div>,
          document.body,
        )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {plan.cuadrillas.map(c => (
              <button
                key={c.indice}
                onClick={() => alternar(c.indice)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-opacity ${
                  visibles.has(c.indice) ? '' : 'opacity-40'
                }`}
                style={{ borderColor: c.color, color: c.color }}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: c.color }}
                />
                {c.nombre.replace('Cuadrilla ', '')}
              </button>
            ))}
            {plan.dias > 1 && (
              <select
                value={dia ?? ''}
                onChange={e =>
                  setDia(e.target.value ? Number(e.target.value) : null)
                }
                className="ml-auto rounded-lg border border-slate-300 px-2 py-1 text-xs"
                aria-label="Día"
              >
                <option value="">Todos los días</option>
                {Array.from({ length: plan.dias }, (_, i) => (
                  <option key={i} value={i + 1}>
                    Día {i + 1}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="h-[55vh] lg:h-[calc(100vh-260px)]">
            <Suspense fallback={<Esqueleto filas={1} alto="h-full" />}>
              <Mapa
                plan={plan}
                visibles={visibles}
                diaElegido={dia}
                titulosSumar={titulosSumar}
                editando={editando}
                seleccion={seleccion}
                alAlternar={alternarSeleccion}
                alSeleccionar={agregarSeleccion}
                dibujando={dibujando}
                alTerminarDibujo={() => setDibujando(false)}
              />
            </Suspense>
          </div>
        </div>

        <div className="space-y-2 lg:max-h-[calc(100vh-220px)] lg:overflow-y-auto">
          {plan.cuadrillas.map(c => (
            <div
              key={c.indice}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <button
                onClick={() =>
                  setAbierta(a => (a === c.indice ? null : c.indice))
                }
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
                aria-expanded={abierta === c.indice}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ background: c.color }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    {c.nombre}
                    {c.tiemposEstimados && (
                      <span
                        className="ml-1.5 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700"
                        title="El motor no respondió: orden y horarios en línea recta"
                      >
                        aproximada
                      </span>
                    )}
                    {plan.bases.length > 1 && (
                      <span className="font-normal text-slate-500">
                        {' '}
                        · {plan.bases[c.base]?.nombre}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {c.dias.length} día{c.dias.length === 1 ? '' : 's'} ·{' '}
                    {c.grupos.length} paradas · {c.puntos} puntos ·{' '}
                    {numero(c.kmVehiculo)} km
                  </span>
                  {encabezados.sumar.length > 0 && (
                    <span className="block truncate text-xs text-slate-700">
                      {encabezados.sumar
                        .map((t, i) => `${t}: ${numero(c.sumas[i] ?? 0)}`)
                        .join(' · ')}
                    </span>
                  )}
                </span>
                <span
                  className={`text-slate-400 transition-transform ${abierta === c.indice ? 'rotate-180' : ''}`}
                >
                  ▾
                </span>
              </button>
              {abierta === c.indice && (
                <div className="animar-aparecer border-t border-slate-100">
                  <div className="px-3 py-2 text-xs text-slate-500">
                    Trabajo {duracion(c.minutosServicio)} · Viaje{' '}
                    {duracion(c.minutosViaje)}
                  </div>
                  {c.dias.map(d => (
                    <div key={d.numero} className="border-t border-slate-100">
                      <div className="flex items-center justify-between bg-slate-50 px-3 py-1.5 text-xs">
                        <span className="font-semibold">
                          Día {d.numero} · {d.etiqueta}
                        </span>
                        <span className="text-slate-500">
                          {aHora(d.salida)}–{aHora(d.regreso)}
                        </span>
                      </div>
                      <ol className="text-sm">
                        {d.paradas.map((p, i) => {
                          const g = plan.grupos[p.grupo]!;
                          const principal = g.puntos[g.principal]!;
                          const almuerzoAntes = i === indiceAlmuerzo(d);
                          return (
                            <li key={p.grupo}>
                              {almuerzoAntes && d.almuerzo && (
                                <div className="px-3 py-1 text-xs text-amber-700">
                                  🍽 Almuerzo {aHora(d.almuerzo.inicio)}–
                                  {aHora(d.almuerzo.fin)}
                                </div>
                              )}
                              <div className="flex gap-2 px-3 py-1.5">
                                <span className="w-10 shrink-0 text-xs tabular-nums text-slate-500">
                                  {aHora(p.llegada)}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate">
                                    <b>{i + 1}.</b> {g.clave}
                                    {principal.nombre && (
                                      <span className="text-slate-500">
                                        {' '}
                                        · {principal.nombre}
                                      </span>
                                    )}
                                  </span>
                                  <span className="block text-xs text-slate-500">
                                    {g.puntos.length} punto
                                    {g.puntos.length === 1 ? '' : 's'} ·{' '}
                                    {duracion(g.servicioMin)}
                                    {encabezados.sumar
                                      .map(
                                        (t, k) =>
                                          ` · ${t}: ${numero(g.sumas[k] ?? 0)}`,
                                      )
                                      .join('')}
                                  </span>
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                      {indiceAlmuerzo(d) === d.paradas.length && d.almuerzo && (
                        <div className="px-3 py-1 text-xs text-amber-700">
                          🍽 Almuerzo {aHora(d.almuerzo.inicio)}–
                          {aHora(d.almuerzo.fin)}
                        </div>
                      )}
                      {d.excede && (
                        <div className="px-3 pb-2 text-xs text-red-600">
                          No cabe en la jornada
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {medicion && (
        <p className="text-xs text-slate-400">{textoMedicion(medicion)}</p>
      )}
    </div>
  );
}
