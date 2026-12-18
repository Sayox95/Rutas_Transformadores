import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import {
  esquemaCambiarPassword,
  type DatosCambiarPassword,
} from '@shared/esquemas';
import { ErrorApi } from '@common/http';
import { useSesion } from '@common/sesion/contexto-sesion';
import { tonos } from '@common/tonos';
import { useAvisos } from '@components/avisos';
import { Boton } from '@components/boton';
import { Campo } from '@components/campo';
import { useCambiarPassword } from '../../hooks/useSesionApi';

export default function PaginaCambiarPassword() {
  const { usuario, recargar } = useSesion();
  const cambiar = useCambiarPassword();
  const avisar = useAvisos();
  const navegar = useNavigate();
  const { register, handleSubmit, formState } = useForm<DatosCambiarPassword>({
    resolver: zodResolver(esquemaCambiarPassword),
  });
  const temporal = usuario?.debeCambiarPassword;
  const error =
    cambiar.error instanceof ErrorApi ? cambiar.error.message : null;
  return (
    <div className="mx-auto max-w-sm p-4 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold">Cambiar contraseña</h1>
        {!temporal && (
          <button
            onClick={() => navegar(-1)}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Salir"
          >
            ✕
          </button>
        )}
      </div>
      {temporal && (
        <p className={`mb-4 rounded-lg px-3 py-2 text-sm ${tonos.aviso}`}>
          Su contraseña es temporal. Cámbiela para continuar.
        </p>
      )}
      {error && (
        <p className={`mb-4 rounded-lg px-3 py-2 text-sm ${tonos.error}`}>
          {error}
        </p>
      )}
      <form
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
        onSubmit={handleSubmit(d =>
          cambiar.mutate(d, {
            onSuccess: async () => {
              await recargar();
              avisar('Contraseña actualizada');
              navegar('/', { replace: true });
            },
          }),
        )}
      >
        <Campo
          etiqueta="Contraseña actual"
          type="password"
          autoComplete="current-password"
          {...register('actual')}
          error={formState.errors.actual?.message}
        />
        <Campo
          etiqueta="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          {...register('nueva')}
          error={formState.errors.nueva?.message}
          ayuda="Mínimo 10 caracteres"
        />
        <Campo
          etiqueta="Confirmar"
          type="password"
          autoComplete="new-password"
          {...register('confirmar')}
          error={formState.errors.confirmar?.message}
        />
        <Boton
          type="submit"
          variante="primario"
          className="w-full"
          ocupado={cambiar.isPending}
        >
          Guardar
        </Boton>
      </form>
    </div>
  );
}
