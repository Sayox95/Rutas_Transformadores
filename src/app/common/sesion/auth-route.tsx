import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { URL_CAMBIAR_PASSWORD, URL_INGRESO } from '@modules/sesion/urls';
import { useAccess, useSesion } from './contexto-sesion';

/** Ruta que exige sesión y alguno de los permisos indicados. */
export function AuthRoute({
  access,
  children,
}: {
  access: string[];
  children: ReactNode;
}) {
  const { usuario } = useSesion();
  const { hasAccess } = useAccess();
  const ubicacion = useLocation();
  if (!usuario)
    return (
      <Navigate
        to={URL_INGRESO}
        replace
        state={{ desde: ubicacion.pathname }}
      />
    );
  if (
    usuario.debeCambiarPassword &&
    ubicacion.pathname !== URL_CAMBIAR_PASSWORD
  ) {
    return <Navigate to={URL_CAMBIAR_PASSWORD} replace />;
  }
  if (!hasAccess(access)) {
    return (
      <div className="p-8 text-center text-slate-500">
        No tiene permiso para ver esta sección.
      </div>
    );
  }
  return <>{children}</>;
}
