import { lazy } from 'react';
import type { RouteObject } from 'react-router-dom';
import { AuthRoute } from '@common/sesion/auth-route';
import { PermisosRutas } from './permisos';
import { URL_GENERAR } from './urls';

const Generar = lazy(() => import('./features/generar/pagina'));

export const rutasRutas: RouteObject[] = [
  {
    path: URL_GENERAR,
    element: (
      <AuthRoute access={[PermisosRutas.Generar]}>
        <Generar />
      </AuthRoute>
    ),
  },
];
