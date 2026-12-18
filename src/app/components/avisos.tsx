import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { tonos } from '@common/tonos';

type Tipo = 'exito' | 'error' | 'info' | 'aviso';
interface Aviso {
  id: number;
  tipo: Tipo;
  texto: string;
}

const Contexto = createContext<(texto: string, tipo?: Tipo) => void>(() => {});

/** Mensajes cortos que se van solos. */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const avisar = useCallback((texto: string, tipo: Tipo = 'exito') => {
    const id = Date.now() + Math.random();
    setAvisos(a => [...a.filter(x => x.texto !== texto), { id, tipo, texto }]);
    setTimeout(
      () => setAvisos(a => a.filter(x => x.id !== id)),
      tipo === 'error' ? 6000 : 3500,
    );
  }, []);
  return (
    <Contexto.Provider value={avisar}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[3000] flex flex-col items-center gap-2 px-4 sm:bottom-6">
          {avisos.map(a => (
            <div
              key={a.id}
              role="status"
              className={`animar-subir pointer-events-auto max-w-md rounded-lg px-4 py-2 text-sm shadow ${tonos[a.tipo]}`}
            >
              {a.texto}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </Contexto.Provider>
  );
}

export const useAvisos = () => useContext(Contexto);
