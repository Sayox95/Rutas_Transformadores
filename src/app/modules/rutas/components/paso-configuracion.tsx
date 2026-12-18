import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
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

  const miUbicacion = () =>
    navigator.geolocation?.getCurrentPosition(
      p => {
        setValue('baseLat', Number(p.coords.latitude.toFixed(6)), {
          shouldValidate: true,
        });
        setValue('baseLon', Number(p.coords.longitude.toFixed(6)), {
          shouldValidate: true,
        });
      },
      () => avisar('No se pudo obtener la ubicación', 'error'),
    );

  return (
    <form
      className="mx-auto max-w-3xl space-y-4"
      onSubmit={handleSubmit(alGenerar)}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Seccion titulo="Base de salida">
          <div className="grid grid-cols-2 gap-3">
            <Campo
              etiqueta="Latitud"
              inputMode="decimal"
              {...register('baseLat')}
              error={e.baseLat?.message}
            />
            <Campo
              etiqueta="Longitud"
              inputMode="decimal"
              {...register('baseLon')}
              error={e.baseLon?.message}
            />
          </div>
          <button
            type="button"
            onClick={miUbicacion}
            className="text-sm text-teal-700 hover:underline"
          >
            Usar mi ubicación
          </button>
        </Seccion>

        <Seccion titulo="Cuadrillas">
          <Controller
            control={control}
            name="automatico"
            render={({ field }) => (
              <Interruptor
                etiqueta="Automático"
                ayuda="Las necesarias para terminar en los días indicados"
                valor={field.value}
                alCambiar={field.onChange}
              />
            )}
          />
          {automatico ? (
            <Campo
              etiqueta="Terminar en (días)"
              type="number"
              min={1}
              {...register('diasObjetivo')}
              error={e.diasObjetivo?.message}
            />
          ) : (
            <Campo
              etiqueta="Número de cuadrillas"
              type="number"
              min={1}
              {...register('cuadrillas')}
              error={e.cuadrillas?.message}
            />
          )}
        </Seccion>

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
        <Boton className="flex-auto sm:flex-none" onClick={alVolver}>
          Anterior
        </Boton>
        <Boton
          type="submit"
          variante="primario"
          className="flex-auto sm:ml-auto sm:flex-none"
          ocupado={generando}
        >
          Generar rutas
        </Boton>
      </div>
    </form>
  );
}
