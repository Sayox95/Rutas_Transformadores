import { Suspense, useEffect } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useActualizacion } from '@common/actualizacion';
import { alFallar } from '@common/http';
import { useAccess, useSesion } from '@common/sesion/contexto-sesion';
import { tonos } from '@common/tonos';
import { useAvisos } from '@components/avisos';
import { Esqueleto } from '@components/esqueleto';
import { menuRutas } from '@modules/rutas';
import { URL_MI_CUENTA } from '@modules/sesion/urls';
import { menuUsuarios } from '@modules/usuarios';

const MENU = [menuRutas, menuUsuarios];

/** Marco de la app: menú lateral en PC, barra inferior en el teléfono. */
export function Layout() {
  const { usuario, estado } = useSesion();
  const { hasAccess } = useAccess();
  const avisar = useAvisos();
  const { pendiente } = useActualizacion();
  useEffect(() => alFallar(e => avisar(e.message, 'error')), [avisar]);

  if (estado.tipo === 'cerrando') {
    return (
      <div className="flex h-full items-center justify-center text-slate-500">
        Cerrando sesión…
      </div>
    );
  }
  const opciones = usuario?.debeCambiarPassword
    ? []
    : MENU.filter(m => hasAccess(m.access));
  const iniciales = (usuario?.nombre ?? '?')
    .split(' ')
    .map(p => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
        <img src="/icono.svg" alt="" className="h-8 w-8" />
        <span className="font-semibold">Rutas</span>
        <nav className="ml-6 hidden gap-1 sm:flex">
          {opciones.map(m => (
            <NavLink
              key={m.url}
              to={m.url}
              end
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm ${isActive ? 'bg-teal-50 font-medium text-teal-800' : 'text-slate-600 hover:bg-slate-100'}`
              }
            >
              {m.etiqueta}
            </NavLink>
          ))}
        </nav>
        <Link
          to={URL_MI_CUENTA}
          className="ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-sm font-semibold text-white"
          aria-label="Mi cuenta"
          title={usuario?.nombre}
        >
          {iniciales}
        </Link>
      </header>
      {pendiente && (
        <div className={`px-4 py-1.5 text-center text-xs ${tonos.info}`}>
          Hay una versión nueva: se aplicará al terminar.
        </div>
      )}
      <main className="min-h-0 flex-1 overflow-y-auto pb-16 sm:pb-0">
        <Suspense
          fallback={
            <div className="p-6">
              <Esqueleto filas={4} />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      {opciones.length > 1 && (
        <nav className="fixed inset-x-0 bottom-0 z-[1000] flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
          {opciones.map(m => (
            <NavLink
              key={m.url}
              to={m.url}
              end
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center py-2 text-xs ${isActive ? 'text-teal-700' : 'text-slate-500'}`
              }
            >
              <span className="text-lg">{m.icono}</span>
              {m.etiqueta}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
