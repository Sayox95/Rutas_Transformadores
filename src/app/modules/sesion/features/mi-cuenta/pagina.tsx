import { Link } from 'react-router-dom';
import { useSesion } from '@common/sesion/contexto-sesion';
import { Boton } from '@components/boton';
import { useConfirmar } from '@components/confirmar';
import { capturaEnCurso } from '@common/captura';
import { URL_CAMBIAR_PASSWORD } from '../../urls';

export default function PaginaMiCuenta() {
  const { usuario, salir } = useSesion();
  const confirmar = useConfirmar();
  if (!usuario) return null;
  const cerrar = async () => {
    const enCurso = capturaEnCurso();
    const ok = await confirmar({
      titulo: 'Cerrar sesión',
      texto: enCurso
        ? 'Tiene un archivo cargado: se descartará al cerrar la sesión.'
        : undefined,
      aceptar: 'Cerrar sesión',
      peligro: enCurso,
    });
    if (ok) await salir();
  };
  return (
    <div className="mx-auto max-w-lg space-y-4 p-4 sm:p-6">
      <h1 className="text-lg font-semibold">Mi cuenta</h1>
      <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
        <dt className="text-slate-500">Nombre</dt>
        <dd>{usuario.nombre}</dd>
        <dt className="text-slate-500">Usuario</dt>
        <dd>{usuario.usuario}</dd>
        <dt className="text-slate-500">Correo</dt>
        <dd>{usuario.correo}</dd>
        <dt className="text-slate-500">Rol</dt>
        <dd className="flex flex-wrap gap-1">
          {usuario.roles.map(r => (
            <span
              key={r.codigo}
              className="rounded-full bg-slate-100 px-2 py-0.5 text-xs"
            >
              {r.nombre}
            </span>
          ))}
        </dd>
        <dt className="text-slate-500">Versión</dt>
        <dd>{__VERSION_APP__}</dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Link to={URL_CAMBIAR_PASSWORD} className="flex-auto sm:flex-none">
          <Boton className="w-full">Cambiar contraseña</Boton>
        </Link>
        <Boton
          variante="peligro"
          className="flex-auto sm:flex-none"
          onClick={cerrar}
        >
          Cerrar sesión
        </Boton>
      </div>
    </div>
  );
}
