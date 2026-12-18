import type { ReactNode } from 'react';

/** Marco de las pantallas sin sesión. */
export function MarcoPublico({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <div className="animar-aparecer w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <img src="/icono.svg" alt="" className="h-10 w-10" />
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-teal-700">
              UTCD
            </div>
            <div className="font-semibold">Generador de rutas</div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="mb-4 text-lg font-semibold">{titulo}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}
