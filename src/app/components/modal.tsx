import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  abierto: boolean;
  titulo: string;
  alCerrar: () => void;
  children: ReactNode;
  ancho?: string;
}

/**
 * Ventana sobre la página (en <body>, para no quedar debajo de paneles fijos).
 * En el teléfono sube desde abajo. Esc o clic afuera cierran.
 */
export function Modal({
  abierto,
  titulo,
  alCerrar,
  children,
  ancho = 'sm:max-w-lg',
}: Props) {
  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [abierto, alCerrar]);
  if (!abierto) return null;
  return createPortal(
    <div
      className="animar-fundir fixed inset-0 z-[2000] flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4"
      onMouseDown={e => e.target === e.currentTarget && alCerrar()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={`animar-subir max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl ${ancho}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
          <h2 className="font-semibold">{titulo}</h2>
          <button
            onClick={alCerrar}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
