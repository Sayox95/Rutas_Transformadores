import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import {
  esquemaSolicitarCuenta,
  type DatosSolicitarCuenta,
} from '@shared/esquemas';
import { ErrorApi } from '@common/http';
import { tonos } from '@common/tonos';
import { Boton } from '@components/boton';
import { Campo } from '@components/campo';
import { MarcoPublico } from '../../components/marco-publico';
import { useSolicitarCuenta } from '../../hooks/useSesionApi';
import { URL_INGRESO } from '../../urls';

export default function PaginaSolicitarCuenta() {
  const solicitar = useSolicitarCuenta();
  const { register, handleSubmit, formState } = useForm<DatosSolicitarCuenta>({
    resolver: zodResolver(esquemaSolicitarCuenta),
  });
  if (solicitar.isSuccess) {
    return (
      <MarcoPublico titulo="Solicitud enviada">
        <p className="text-sm text-slate-600">
          Su usuario será <b>{solicitar.data.usuario}</b>. Podrá ingresar cuando
          el administrador apruebe la cuenta.
        </p>
        <Link
          to={URL_INGRESO}
          className="mt-4 block text-center text-sm text-teal-700"
        >
          Volver al ingreso
        </Link>
      </MarcoPublico>
    );
  }
  const error =
    solicitar.error instanceof ErrorApi ? solicitar.error.message : null;
  return (
    <MarcoPublico titulo="Solicitar cuenta">
      {error && (
        <p className={`mb-4 rounded-lg px-3 py-2 text-sm ${tonos.error}`}>
          {error}
        </p>
      )}
      <form
        className="space-y-4"
        onSubmit={handleSubmit(d => solicitar.mutate(d))}
      >
        <Campo
          etiqueta="Correo institucional"
          type="email"
          autoComplete="email"
          {...register('correo')}
          error={formState.errors.correo?.message}
        />
        <Campo
          etiqueta="Nombre"
          {...register('nombre')}
          error={formState.errors.nombre?.message}
        />
        <Campo
          etiqueta="Celular"
          type="tel"
          inputMode="tel"
          {...register('telefono')}
          error={formState.errors.telefono?.message}
        />
        <Campo
          etiqueta="Contraseña"
          type="password"
          autoComplete="new-password"
          {...register('password')}
          error={formState.errors.password?.message}
          ayuda="Mínimo 10 caracteres"
        />
        <Boton
          type="submit"
          variante="primario"
          className="w-full"
          ocupado={solicitar.isPending}
        >
          Enviar solicitud
        </Boton>
      </form>
      <Link
        to={URL_INGRESO}
        className="mt-4 block text-center text-sm text-teal-700"
      >
        Ya tengo cuenta
      </Link>
    </MarcoPublico>
  );
}
