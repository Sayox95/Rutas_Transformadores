import { lazy } from 'react';
import type { RouteObject } from 'react-router-dom';
import { AuthRoute } from '@common/sesion/auth-route';
import { PermisosUsuarios } from './permisos';
import { URL_ROLES, URL_USUARIOS } from './urls';

const Lista = lazy(() => import('./features/lista/pagina'));
const Ficha = lazy(() => import('./features/ficha/pagina'));
const Roles = lazy(() => import('./features/roles/pagina'));
const acceso = [PermisosUsuarios.Gestionar];

export const rutasUsuarios: RouteObject[] = [
  {
    path: URL_USUARIOS,
    element: (
      <AuthRoute access={acceso}>
        <Lista />
      </AuthRoute>
    ),
  },
  {
    path: URL_ROLES,
    element: (
      <AuthRoute access={acceso}>
        <Roles />
      </AuthRoute>
    ),
  },
  {
    path: `${URL_USUARIOS}/:id`,
    element: (
      <AuthRoute access={acceso}>
        <Ficha />
      </AuthRoute>
    ),
  },
];
