import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Boton } from './boton';
import { Modal } from './modal';

interface Pedido {
  titulo: string;
  texto?: string;
  aceptar?: string;
  peligro?: boolean;
}

const Contexto = createContext<(p: Pedido) => Promise<boolean>>(
  async () => false,
);

/** Confirmación antes de una acción irreversible; Esc o clic afuera = cancelar. */
export function ProveedorConfirmar({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const resolver = useRef<(v: boolean) => void>(() => {});
  const confirmar = useCallback(
    (p: Pedido) =>
      new Promise<boolean>(res => {
        resolver.current = res;
        setPedido(p);
      }),
    [],
  );
  const cerrar = useCallback((v: boolean) => {
    resolver.current(v);
    setPedido(null);
  }, []);
  const cancelar = useCallback(() => cerrar(false), [cerrar]);
  return (
    <Contexto.Provider value={confirmar}>
      {children}
      <Modal
        abierto={!!pedido}
        titulo={pedido?.titulo ?? ''}
        alCerrar={cancelar}
        ancho="sm:max-w-sm"
      >
        {pedido?.texto && (
          <p className="mb-5 text-sm text-slate-600">{pedido.texto}</p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Boton className="flex-auto sm:flex-none" onClick={cancelar}>
            Cancelar
          </Boton>
          <Boton
            className="flex-auto sm:flex-none"
            variante={pedido?.peligro ? 'peligro' : 'primario'}
            onClick={() => cerrar(true)}
          >
            {pedido?.aceptar ?? 'Aceptar'}
          </Boton>
        </div>
      </Modal>
    </Contexto.Provider>
  );
}

export const useConfirmar = () => useContext(Contexto);
