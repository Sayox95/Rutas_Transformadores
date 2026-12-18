import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { alTerminarSesion, ErrorApi } from '@common/http';
import { apiSesion, type UsuarioSesion } from '@modules/sesion/api';

const RECORDADA = 'utcd_rutas_sesion';
const CIERRE_PENDIENTE = 'utcd_rutas_cierre_pendiente';
const CANAL = 'utcd_rutas_sesion';
const DIAS_RECORDAR = 14;

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'sin-sesion'; mensaje?: string }
  | { tipo: 'cerrando' }
  | { tipo: 'activa'; usuario: UsuarioSesion };

interface ValorSesion {
  estado: Estado;
  usuario: UsuarioSesion | null;
  entrar: (u: UsuarioSesion) => void;
  salir: () => Promise<void>;
  recargar: () => Promise<void>;
}

const Contexto = createContext<ValorSesion | null>(null);

function leerRecordada(): UsuarioSesion | null {
  try {
    const r = JSON.parse(localStorage.getItem(RECORDADA) ?? 'null') as {
      usuario: UsuarioSesion;
      confirmadaEn: number;
    } | null;
    if (r && Date.now() - r.confirmadaEn < DIAS_RECORDAR * 86_400_000)
      return r.usuario;
  } catch {
    // Dato dañado: se ignora.
  }
  return null;
}

const recordar = (usuario: UsuarioSesion) =>
  localStorage.setItem(
    RECORDADA,
    JSON.stringify({ usuario, confirmadaEn: Date.now() }),
  );

/**
 * Sesión de la app: abre al instante con la sesión recordada (si el servidor
 * la confirmó en los últimos 14 días) y la confirma en paralelo.
 */
export function ProveedorSesion({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [estado, setEstado] = useState<Estado>(() => {
    const u = localStorage.getItem(CIERRE_PENDIENTE) ? null : leerRecordada();
    return u ? { tipo: 'activa', usuario: u } : { tipo: 'cargando' };
  });

  const olvidar = useCallback(
    (mensaje?: string) => {
      localStorage.removeItem(RECORDADA);
      sessionStorage.clear();
      qc.clear();
      setEstado({ tipo: 'sin-sesion', mensaje });
    },
    [qc],
  );

  const confirmar = useCallback(async () => {
    try {
      if (localStorage.getItem(CIERRE_PENDIENTE)) {
        await apiSesion.logout().catch(e => {
          if (e instanceof ErrorApi && e.status === 0) throw e;
        });
        localStorage.removeItem(CIERRE_PENDIENTE);
        olvidar();
        return;
      }
      const u = await apiSesion.yo();
      recordar(u);
      setEstado({ tipo: 'activa', usuario: u });
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 0) {
        // Sin red: si hay sesión recordada se sigue usando.
        setEstado(s => (s.tipo === 'cargando' ? { tipo: 'sin-sesion' } : s));
        return;
      }
      olvidar();
    }
  }, [olvidar]);

  useEffect(() => {
    void confirmar();
    alTerminarSesion(() =>
      olvidar('Su sesión terminó. Ingrese de nuevo para continuar.'),
    );
    const canal =
      'BroadcastChannel' in window ? new BroadcastChannel(CANAL) : null;
    if (canal) {
      canal.onmessage = e => {
        if (e.data === 'cerrada') olvidar('Sesión cerrada.');
        if (e.data === 'abierta') void confirmar();
      };
    }
    const alVolver = () => {
      if (localStorage.getItem(CIERRE_PENDIENTE)) void confirmar();
    };
    window.addEventListener('online', alVolver);
    return () => {
      canal?.close();
      window.removeEventListener('online', alVolver);
    };
  }, [confirmar, olvidar]);

  const entrar = useCallback((u: UsuarioSesion) => {
    recordar(u);
    setEstado({ tipo: 'activa', usuario: u });
    if ('BroadcastChannel' in window)
      new BroadcastChannel(CANAL).postMessage('abierta');
  }, []);

  const salir = useCallback(async () => {
    setEstado({ tipo: 'cerrando' });
    try {
      await apiSesion.logout();
    } catch (e) {
      // Sin señal: el cierre queda pendiente y se hace al volver la red.
      if (e instanceof ErrorApi && e.status === 0) {
        localStorage.setItem(CIERRE_PENDIENTE, '1');
      }
    }
    if ('BroadcastChannel' in window)
      new BroadcastChannel(CANAL).postMessage('cerrada');
    olvidar('Sesión cerrada.');
  }, [olvidar]);

  const valor = useMemo<ValorSesion>(
    () => ({
      estado,
      usuario: estado.tipo === 'activa' ? estado.usuario : null,
      entrar,
      salir,
      recargar: confirmar,
    }),
    [estado, entrar, salir, confirmar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): ValorSesion {
  const v = useContext(Contexto);
  if (!v) throw new Error('Falta ProveedorSesion');
  return v;
}

/** Permisos en pantalla: la app pregunta por permisos, nunca por perfiles. */
export function useAccess() {
  const { usuario } = useSesion();
  return useMemo(
    () => ({
      hasAccess: (acceso: string[]) =>
        !!usuario &&
        (acceso.length === 0 || acceso.some(p => usuario.permisos.includes(p))),
    }),
    [usuario],
  );
}
