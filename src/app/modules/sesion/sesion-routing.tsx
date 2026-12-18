import { lazy } from 'react';
import type { RouteObject } from 'react-router-dom';
import { AuthRoute } from '@common/sesion/auth-route';
import {
  URL_CAMBIAR_PASSWORD,
  URL_INGRESO,
  URL_MI_CUENTA,
  URL_SOLICITAR_CUENTA,
} from './urls';

const Ingreso = lazy(() => import('./features/ingreso/pagina'));
const Solicitar = lazy(() => import('./features/solicitar-cuenta/pagina'));
const Cambiar = lazy(() => import('./features/cambiar-password/pagina'));
const MiCuenta = lazy(() => import('./features/mi-cuenta/pagina'));

/** Rutas sin layout (sin sesión). */
export const rutasPublicasSesion: RouteObject[] = [
  { path: URL_INGRESO, element: <Ingreso /> },
  { path: URL_SOLICITAR_CUENTA, element: <Solicitar /> },
];

/** Rutas con layout. Lo propio de la cuenta: solo sesión. */
export const rutasSesion: RouteObject[] = [
  {
    path: URL_CAMBIAR_PASSWORD,
    element: (
      <AuthRoute access={[]}>
        <Cambiar />
      </AuthRoute>
    ),
  },
  {
    path: URL_MI_CUENTA,
    element: (
      <AuthRoute access={[]}>
        <MiCuenta />
      </AuthRoute>
    ),
  },
];
