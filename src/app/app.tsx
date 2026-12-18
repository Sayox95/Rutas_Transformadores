import { Suspense } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { useSesion } from '@common/sesion/contexto-sesion';
import { Esqueleto } from '@components/esqueleto';
import { Layout } from '@layout/layout';
import { rutasRutas } from '@modules/rutas';
import { rutasPublicasSesion, rutasSesion } from '@modules/sesion';
import { rutasUsuarios } from '@modules/usuarios';

const router = createBrowserRouter([
  ...rutasPublicasSesion,
  {
    element: <Layout />,
    children: [...rutasRutas, ...rutasUsuarios, ...rutasSesion],
  },
  {
    path: '*',
    element: (
      <div className="p-8 text-center text-slate-500">Página no encontrada</div>
    ),
  },
]);

export function App() {
  const { estado } = useSesion();
  if (estado.tipo === 'cargando') {
    return (
      <div className="mx-auto max-w-md p-6">
        <Esqueleto filas={3} />
      </div>
    );
  }
  return (
    <Suspense fallback={null}>
      <RouterProvider router={router} />
    </Suspense>
  );
}
