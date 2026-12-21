import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { esquemaConfigRutas, type DatosConfigRutas } from '@shared/esquemas';
import { useAvisos } from '@components/avisos';
import { Boton } from '@components/boton';
import { Campo } from '@components/campo';
import { Interruptor } from '@components/interruptor';

interface Props {
  inicial: DatosConfigRutas;
  hayGrupos: boolean;
  generando: boolean;
  alVolver: () => void;
  alGenerar: (d: DatosConfigRutas) => void;
  /** Si ya hay rutas generadas: volver a ellas sin recalcular. */
  alVerRutas?: () => void;
}

const Seccion = ({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) => (
  <fieldset className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
    <legend className="px-1 text-sm font-semibold">{titulo}</legend>
    {children}
  </fieldset>
);

/** Base, cuadrillas, jornada y tiempos. */
export function PasoConfiguracion({
  inicial,
  hayGrupos,
  generando,
  alVolver,
  alGenerar,
  alVerRutas,
}: Props) {
  const avisar = useAvisos();
  const { register, handleSubmit, control, watch, setValue, formState } =
    useForm<DatosConfigRutas>({
      resolver: zodResolver(esquemaConfigRutas),
      defaultValues: inicial,
    });
  const e = formState.errors;
  const automatico = watch('automatico');
  const almuerzo = watch('almuerzoActivo');

  const { fields, append, remove } = useFieldArray({ control, name: 'bases' });

  const fijar = (i: number, lat: number, lon: number) => {
    setValue(`bases.${i}.lat`, Number(lat.toFixed(6)), {
      shouldValidate: true,
    });
    setValue(`bases.${i}.lon`, Number(lon.toFixed(6)), {
      shouldValidate: true,
    });
  };

  const miUbicacion = (i: number) =>
    navigator.geolocation?.getCurrentPosition(
      p => fijar(i, p.coords.latitude, p.coords.longitude),
      () => avisar('No se pudo obtener la ubicación', 'error'),
    );

  /** Pegar «15.52, -88.02» en la latitud llena las dos casillas. */
  const pegarPar = (i: number) => (ev: React.ClipboardEvent) => {
    const nums = ev.clipboardData
      .getData('text')
      .match(/-?\d+(?:\.\d+)?/g)
      ?.map(Number);
    if (nums?.length !== 2) return;
    ev.preventDefault();
    fijar(i, nums[0]!, nums[1]!);
  };

  const agregarBase = () =>
    append({
      nombre: `Base ${fields.length + 1}`,
      lat: '' as unknown as number,
      lon: '' as unknown as number,
      cuadrillas: 1,
    });

  return (
    <form
      className="mx-auto max-w-3xl space-y-4"
      onSubmit={handleSubmit(alGenerar)}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <fieldset className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 md:col-span-2">
          <legend className="px-1 text-sm font-semibold">
            Bases y cuadrillas
          </legend>
          <Controller
            control={control}
            name="automatico"
            render={({ field }) => (
              <Interruptor
                etiqueta="Automático"
                ayuda="Calcula cuántas cuadrillas necesita cada base para terminar en los días indicados"
                valor={field.value}
                alCambiar={field.onChange}
              />
            )}
          />
          {automatico && (
            <Campo
              etiqueta="Terminar en (días)"
              type="number"
              min={1}
              className="max-w-48"
              {...register('diasObjetivo')}
              error={e.diasObjetivo?.message}
            />
          )}
          <ul className="space-y-3">
            {fields.map((f, i) => {
              const eb = e.bases?.[i];
              return (
                <li
                  key={f.id}
                  className="animar-aparecer grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1.4fr_1fr_1fr_auto_auto] sm:items-start"
                >
                  <Campo
                    etiqueta="Base"
                    className="col-span-2 sm:col-span-1"
                    {...register(`bases.${i}.nombre`)}
                    error={eb?.nombre?.message}
                  />
                  <Campo
                    etiqueta="Latitud"
                    inputMode="decimal"
                    onPaste={pegarPar(i)}
                    {...register(`bases.${i}.lat`)}
                    error={eb?.lat?.message}
                  />
                  <Campo
                    etiqueta="Longitud"
                    inputMode="decimal"
                    {...register(`bases.${i}.lon`)}
                    error={eb?.lon?.message}
                  />
                  {automatico ? (
                    <span className="hidden sm:block" />
                  ) : (
                    <Campo
                      etiqueta="Cuadrillas"
                      type="number"
                      min={0}
                      className="sm:w-28"
                      {...register(`bases.${i}.cuadrillas`)}
                      error={eb?.cuadrillas?.message}
                    />
                  )}
                  <div className="flex items-end gap-3 self-stretch pb-2 text-sm sm:pt-6">
                    <button
                      type="button"
                      onClick={() => miUbicacion(i)}
                      className="text-teal-700 hover:underline"
                    >
                      Mi ubicación
                    </button>
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(i)}
                        className="text-red-700 hover:underline"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {e.bases?.root?.message || e.bases?.message ? (
            <p className="animar-aparecer text-sm text-red-700">
              {e.bases?.root?.message ?? e.bases?.message}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {fields.length < 20 && (
              <button
                type="button"
                onClick={agregarBase}
                className="text-sm font-medium text-teal-700 hover:underline"
              >
                + Agregar base
              </button>
            )}
            <span className="text-xs text-slate-500">
              Puede pegar «latitud, longitud» en la casilla de latitud.
            </span>
          </div>
        </fieldset>

        <Seccion titulo="Jornada">
          <Campo
            etiqueta="Primer día"
            type="date"
            {...register('fechaInicio')}
            error={e.fechaInicio?.message}
          />
          <div className="grid grid-cols-2 gap-3">
            <Campo
              etiqueta="Inicio"
              type="time"
              {...register('inicio')}
              error={e.inicio?.message}
            />
            <Campo
              etiqueta="Fin"
              type="time"
              {...register('fin')}
              error={e.fin?.message}
            />
          </div>
          <Controller
            control={control}
            name="almuerzoActivo"
            render={({ field }) => (
              <Interruptor
                etiqueta="Almuerzo"
                valor={field.value}
                alCambiar={field.onChange}
              />
            )}
          />
          {almuerzo && (
            <div className="grid grid-cols-2 gap-3">
              <Campo
                etiqueta="Hora"
                type="time"
                {...register('almuerzoInicio')}
              />
              <Campo
                etiqueta="Minutos"
                type="number"
                min={0}
                step={15}
                {...register('almuerzoMinutos')}
              />
            </div>
          )}
          <Controller
            control={control}
            name="sinFinDeSemana"
            render={({ field }) => (
              <Interruptor
                etiqueta="Sin sábados ni domingos"
                valor={field.value}
                alCambiar={field.onChange}
              />
            )}
          />
        </Seccion>

        <Seccion titulo="Tiempos">
          <div className={hayGrupos ? 'grid grid-cols-2 gap-3' : ''}>
            {/* Sin grupos, cada punto es su propia parada: basta un tiempo. */}
            {hayGrupos && (
              <Campo
                etiqueta="Min. por grupo"
                type="number"
                min={0}
                step={0.5}
                inputMode="decimal"
                {...register('minutosPorGrupo')}
                ayuda="Estacionar y prepararse"
              />
            )}
            <Campo
              etiqueta="Min. por punto"
              type="number"
              min={0}
              step={0.5}
              inputMode="decimal"
              {...register('minutosPorPunto')}
              ayuda="Atender cada punto, si el archivo no trae su tiempo"
            />
          </div>
          <Campo
            etiqueta="Factor de tráfico"
            type="number"
            min={1}
            max={4}
            step={0.1}
            inputMode="decimal"
            {...register('factorTrafico')}
            error={e.factorTrafico?.message}
            ayuda="1 = sin tráfico · 1,8 = ciudad"
          />
          {hayGrupos && (
            <Controller
              control={control}
              name="caminataConMotor"
              render={({ field }) => (
                <Interruptor
                  etiqueta="Caminata por calles"
                  ayuda="Más exacta; consulta más al motor"
                  valor={field.value}
                  alCambiar={field.onChange}
                />
              )}
            />
          )}
          <Controller
            control={control}
            name="trazados"
            render={({ field }) => (
              <Interruptor
                etiqueta="Trazado por calles en el mapa"
                valor={field.value}
                alCambiar={field.onChange}
              />
            )}
          />
        </Seccion>
      </div>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        {/* Desde las rutas solo se ajusta la configuración: se vuelve a
            ellas, no a las columnas. */}
        {alVerRutas ? (
          <Boton className="flex-auto sm:flex-none" onClick={alVerRutas}>
            Volver a las rutas
          </Boton>
        ) : (
          <Boton className="flex-auto sm:flex-none" onClick={alVolver}>
            Anterior
          </Boton>
        )}
        <Boton
          type="submit"
          variante="primario"
          className="flex-auto sm:ml-auto sm:flex-none"
          ocupado={generando}
        >
          {alVerRutas ? 'Generar de nuevo' : 'Generar rutas'}
        </Boton>
      </div>
    </form>
  );
}
