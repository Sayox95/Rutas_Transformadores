import { useCallback, useEffect, useMemo, useState } from 'react';
import { MAX_CUADRILLAS } from '@shared/constantes';
import type { DatosConfigRutas } from '@shared/esquemas';
import {
  huellaEncabezados,
  sugerirRoles,
  validarMapeo,
  type Mapeo,
} from '@shared/rutas/columnas';
import type { ConfigPlan } from '@shared/rutas/planificar';
import { construirPuntos } from '@shared/rutas/puntos';
import { marcarCaptura } from '@common/captura';
import { hoy } from '@common/formato';
import { tonos } from '@common/tonos';
import { Boton } from '@components/boton';
import { useConfirmar } from '@components/confirmar';
import { PasoArchivo } from '../../components/paso-archivo';
import { PasoColumnas } from '../../components/paso-columnas';
import { PasoConfiguracion } from '../../components/paso-configuracion';
import { Progreso } from '../../components/progreso';
import { Resultado } from '../../components/resultado';
import { useGenerarRutas } from '../../hooks/useGenerarRutas';
import { leerArchivo, type Archivo } from '../../models/leer-archivo';

const PASOS = ['Archivo', 'Columnas', 'Configuración', 'Rutas'];
const CLAVE_CONFIG = 'utcd_rutas_config';
const CLAVE_MAPEOS = 'utcd_rutas_mapeos';

const CONFIG_INICIAL: DatosConfigRutas = {
  bases: [{ nombre: 'Base 1', lat: 15.488029, lon: -87.979872, cuadrillas: 2 }],
  automatico: false,
  diasObjetivo: 5,
  fechaInicio: hoy(),
  inicio: '07:00',
  fin: '16:00',
  almuerzoActivo: true,
  almuerzoInicio: '12:00',
  almuerzoMinutos: 60,
  sinFinDeSemana: true,
  minutosPorGrupo: 0,
  minutosPorPunto: 10,
  factorTrafico: 1.5,
  caminataConMotor: false,
  trazados: true,
};

/** Solo la configuración y los mapeos se recuerdan en este navegador, nunca datos. */
function leerLocal<T>(clave: string, def: T): T {
  try {
    return {
      ...def,
      ...(JSON.parse(localStorage.getItem(clave) ?? 'null') ?? {}),
    };
  } catch {
    return def;
  }
}

/** Configuración recordada; la de una sola base pasa a la lista de bases. */
function configRecordada(): DatosConfigRutas {
  const c = leerLocal<
    DatosConfigRutas & {
      baseLat?: number;
      baseLon?: number;
      cuadrillas?: number;
    }
  >(CLAVE_CONFIG, CONFIG_INICIAL);
  const { baseLat, baseLon, cuadrillas, ...resto } = c;
  if (
    baseLat !== undefined &&
    baseLon !== undefined &&
    c.bases === CONFIG_INICIAL.bases
  ) {
    resto.bases = [
      {
        nombre: 'Base 1',
        lat: baseLat,
        lon: baseLon,
        cuadrillas: cuadrillas ?? 1,
      },
    ];
  }
  return { ...resto, fechaInicio: hoy() };
}

export default function PaginaGenerar() {
  const confirmar = useConfirmar();
  const [paso, setPaso] = useState(0);
  const [archivo, setArchivo] = useState<Archivo | null>(null);
  const [archivoOriginal, setArchivoOriginal] = useState<File | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [mapeo, setMapeo] = useState<Mapeo>([]);
  const [valorPrincipal, setValorPrincipal] = useState('');
  const [config, setConfig] = useState<DatosConfigRutas>(configRecordada);
  const {
    generar,
    avance,
    plan,
    medicion,
    error,
    limpiar,
    editar,
    reintentar,
    mensajeRecalculo,
    deshacer,
    puedeDeshacer,
    recalculando,
  } = useGenerarRutas();

  // Con un archivo cargado: avisar antes de salir y no actualizar la app.
  useEffect(() => {
    marcarCaptura(!!archivo);
    if (!archivo) return;
    const antes = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', antes);
    return () => window.removeEventListener('beforeunload', antes);
  }, [archivo]);
  useEffect(() => () => marcarCaptura(false), []);

  const cargar = useCallback(
    async (f: File, hoja?: string) => {
      setLeyendo(true);
      setErrorArchivo(null);
      try {
        const a = await leerArchivo(f, hoja);
        const recordados = leerLocal<
          Record<string, { mapeo: Mapeo; principal: string }>
        >(CLAVE_MAPEOS, {});
        const previo = recordados[huellaEncabezados(a.encabezados)];
        setArchivo(a);
        setArchivoOriginal(f);
        setMapeo(
          previo?.mapeo.length === a.encabezados.length
            ? previo.mapeo
            : sugerirRoles(a.encabezados),
        );
        setValorPrincipal(previo?.principal ?? '');
        limpiar();
        setPaso(1);
      } catch (e) {
        setErrorArchivo(
          e instanceof Error ? e.message : 'No se pudo leer el archivo',
        );
      } finally {
        setLeyendo(false);
      }
    },
    [limpiar],
  );

  const { puntos, errores } = useMemo(
    () =>
      archivo
        ? construirPuntos(archivo.filas, mapeo)
        : { puntos: [], errores: [] },
    [archivo, mapeo],
  );
  const erroresMapeo = useMemo(
    () => validarMapeo(mapeo, valorPrincipal),
    [mapeo, valorPrincipal],
  );
  const hayGrupos = mapeo.some(d => d.rol === 'grupo');
  // Se puede volver a las rutas sin recalcular mientras las columnas sigan
  // igual que cuando se generaron.
  const [firmaPlan, setFirmaPlan] = useState('');
  const firmaActual = JSON.stringify({ mapeo, valorPrincipal });
  const puedeVolver = !!plan && !avance && firmaPlan === firmaActual;
  const encabezados = useMemo(
    () => ({
      sumar: mapeo.flatMap((d, i) =>
        d.rol === 'sumar' ? [archivo?.encabezados[i] ?? ''] : [],
      ),
      mostrar: mapeo.flatMap((d, i) =>
        d.rol === 'mostrar' ? [archivo?.encabezados[i] ?? ''] : [],
      ),
    }),
    [mapeo, archivo],
  );

  const aConfiguracion = () => {
    if (!archivo) return;
    const recordados = leerLocal<Record<string, unknown>>(CLAVE_MAPEOS, {});
    recordados[huellaEncabezados(archivo.encabezados)] = {
      mapeo,
      principal: valorPrincipal,
    };
    localStorage.setItem(CLAVE_MAPEOS, JSON.stringify(recordados));
    setPaso(2);
  };

  const alGenerar = async (d: DatosConfigRutas) => {
    if (
      puedeVolver &&
      !(await confirmar({
        titulo: 'Generar de nuevo',
        texto:
          'Las rutas actuales y los cambios hechos en el mapa se reemplazarán por unas nuevas. Si solo quería revisar la configuración, use «Volver a las rutas».',
        aceptar: 'Generar de nuevo',
      }))
    ) {
      return;
    }
    setConfig(d);
    setFirmaPlan(firmaActual);
    const { fechaInicio: _f, ...recordar } = d;
    localStorage.setItem(CLAVE_CONFIG, JSON.stringify(recordar));
    const plano: ConfigPlan = {
      bases: d.bases,
      automatico: d.automatico,
      diasObjetivo: d.diasObjetivo,
      maxCuadrillas: MAX_CUADRILLAS,
      valorPrincipal,
      minutosPorGrupo: hayGrupos ? d.minutosPorGrupo : 0,
      minutosPorPunto: d.minutosPorPunto,
      minutosPorUnidad: mapeo
        .filter(m => m.rol === 'sumar')
        .map(m => m.minutosPorUnidad ?? 0),
      factorTrafico: d.factorTrafico,
      caminataConMotor: d.caminataConMotor,
      trazados: d.trazados,
      jornada: {
        inicio: d.inicio,
        fin: d.fin,
        almuerzo: {
          activo: d.almuerzoActivo,
          inicio: d.almuerzoInicio,
          minutos: d.almuerzoMinutos,
        },
        fechaInicio: d.fechaInicio,
        sinFinDeSemana: d.sinFinDeSemana,
      },
    };
    setPaso(3);
    await generar(puntos, plano);
  };

  const nuevo = async () => {
    if (
      archivo &&
      !(await confirmar({
        titulo: 'Cargar otro archivo',
        texto: plan
          ? 'Las rutas generadas y los cambios hechos en el mapa se perderán: no se guardan en ningún lado. Si las necesita, descárguelas antes.'
          : 'Se descartará el archivo cargado y su configuración de columnas quedará recordada.',
        aceptar: plan ? 'Descartar y cargar otro' : 'Continuar',
        peligro: !!plan,
      }))
    ) {
      return;
    }
    setArchivo(null);
    setArchivoOriginal(null);
    limpiar();
    setPaso(0);
  };

  return (
    // En el resultado se usa todo el ancho: el mapa necesita espacio.
    <div
      className={`mx-auto space-y-4 p-4 ${
        paso === 3 && plan
          ? 'max-w-none sm:px-5 sm:py-4'
          : 'max-w-[1400px] sm:p-6'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-semibold">Generar rutas</h1>
        <ol className="flex flex-wrap items-center gap-1 text-xs">
          {PASOS.map((p, i) => (
            <li key={p} className="flex items-center gap-1">
              {i === 3 && puedeVolver && paso !== 3 ? (
                <button
                  type="button"
                  onClick={() => setPaso(3)}
                  className="rounded-full bg-teal-100 px-2.5 py-1 text-teal-800 underline-offset-2 transition-colors hover:bg-teal-200 hover:underline"
                >
                  {i + 1}. {p}
                </button>
              ) : (
                <span
                  className={`rounded-full px-2.5 py-1 transition-colors duration-300 ${
                    i === paso
                      ? 'bg-teal-700 text-white'
                      : i < paso
                        ? 'bg-teal-100 text-teal-800'
                        : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {i + 1}. {p}
                </span>
              )}
              {i < PASOS.length - 1 && (
                <span className="text-slate-300">›</span>
              )}
            </li>
          ))}
        </ol>
        {archivo && (
          <span className="ml-auto flex items-center gap-2 text-xs text-slate-500">
            <span className="max-w-48 truncate" title={archivo.nombre}>
              {archivo.nombre}
            </span>
            {archivo.hojas.length > 1 && archivoOriginal && (
              <select
                value={archivo.hoja}
                onChange={e => cargar(archivoOriginal, e.target.value)}
                className="rounded border border-slate-300 px-1 py-0.5"
                aria-label="Hoja"
              >
                {archivo.hojas.map(h => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            )}
            <button className="text-teal-700 hover:underline" onClick={nuevo}>
              Cambiar
            </button>
          </span>
        )}
      </div>

      {/* Cada paso entra con un desvanecido corto. */}
      <div key={paso} className="animar-aparecer space-y-4">
        {paso === 0 && (
          <PasoArchivo
            cargando={leyendo}
            error={errorArchivo}
            alElegir={f => cargar(f)}
          />
        )}

        {paso === 1 && archivo && (
          <>
            <PasoColumnas
              encabezados={archivo.encabezados}
              filas={archivo.filas}
              mapeo={mapeo}
              alCambiar={setMapeo}
              valorPrincipal={valorPrincipal}
              alCambiarPrincipal={setValorPrincipal}
              errores={erroresMapeo.length ? [] : errores}
              totalPuntos={erroresMapeo.length ? 0 : puntos.length}
            />
            {erroresMapeo.length > 0 && (
              <ul
                className={`animar-aparecer rounded-xl px-3 py-2 text-sm ${tonos.info}`}
              >
                {erroresMapeo.map(e => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
              <Boton className="flex-auto sm:flex-none" onClick={nuevo}>
                Anterior
              </Boton>
              <Boton
                variante="primario"
                className="flex-auto sm:ml-auto sm:flex-none"
                disabled={erroresMapeo.length > 0 || puntos.length === 0}
                onClick={aConfiguracion}
              >
                Siguiente
              </Boton>
            </div>
          </>
        )}

        {paso === 2 && (
          <PasoConfiguracion
            inicial={config}
            hayGrupos={hayGrupos}
            generando={!!avance}
            alVolver={() => setPaso(1)}
            alGenerar={alGenerar}
            alVerRutas={puedeVolver ? () => setPaso(3) : undefined}
          />
        )}

        {paso === 3 && (
          <>
            {avance && (
              <Progreso
                porcentaje={avance.porcentaje}
                mensaje={avance.mensaje}
              />
            )}
            {error && (
              <div className="animar-aparecer mx-auto max-w-md space-y-3 py-10 text-center">
                <p className={`rounded-lg px-3 py-2 text-sm ${tonos.error}`}>
                  {error}
                </p>
                <Boton onClick={() => setPaso(2)}>Volver</Boton>
              </div>
            )}
            {plan && !avance && archivo && (
              <Resultado
                plan={plan}
                encabezados={encabezados}
                archivo={archivo.nombre}
                alVolver={() => setPaso(2)}
                alNuevo={nuevo}
                alEditar={editar}
                alDeshacer={puedeDeshacer ? deshacer : undefined}
                recalculando={recalculando}
                medicion={medicion}
                alReintentar={reintentar}
                mensajeRecalculo={mensajeRecalculo}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
