import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { esquemaLogin, type DatosLogin } from '@shared/esquemas';
import { ErrorApi } from '@common/http';
import { useSesion } from '@common/sesion/contexto-sesion';
import { tonos } from '@common/tonos';
import { Boton } from '@components/boton';
import { Campo } from '@components/campo';
import { MarcoPublico } from '../../components/marco-publico';
import { useLogin } from '../../hooks/useSesionApi';
import { URL_SOLICITAR_CUENTA } from '../../urls';

export default function PaginaIngreso() {
  const { estado, usuario, entrar } = useSesion();
  const login = useLogin();
  const ubicacion = useLocation();
  const { register, handleSubmit, formState } = useForm<DatosLogin>({
    resolver: zodResolver(esquemaLogin),
  });
  if (usuario) {
    const desde = (ubicacion.state as { desde?: string } | null)?.desde ?? '/';
    return <Navigate to={desde} replace />;
  }
  const mensaje = estado.tipo === 'sin-sesion' ? estado.mensaje : undefined;
  const error = login.error instanceof ErrorApi ? login.error.message : null;
  return (
    <MarcoPublico titulo="Ingresar">
      {mensaje && !error && (
        <p className={`mb-4 rounded-lg px-3 py-2 text-sm ${tonos.info}`}>
          {mensaje}
        </p>
      )}
      {error && (
        <p className={`mb-4 rounded-lg px-3 py-2 text-sm ${tonos.error}`}>
          {error}
        </p>
      )}
      <form
        className="space-y-4"
        onSubmit={handleSubmit(d =>
          login.mutate(d, { onSuccess: u => entrar(u) }),
        )}
      >
        <Campo
          etiqueta="Usuario"
          autoComplete="username"
          autoCapitalize="none"
          {...register('usuario')}
          error={formState.errors.usuario?.message}
        />
        <Campo
          etiqueta="Contraseña"
          type="password"
          autoComplete="current-password"
          {...register('password')}
          error={formState.errors.password?.message}
        />
        <Boton
          type="submit"
          variante="primario"
          className="w-full"
          ocupado={login.isPending}
        >
          Ingresar
        </Boton>
      </form>
      <p className="mt-4 text-center text-sm">
        <Link
          to={URL_SOLICITAR_CUENTA}
          className="text-teal-700 hover:underline"
        >
          Solicitar cuenta
        </Link>
      </p>
    </MarcoPublico>
  );
}
