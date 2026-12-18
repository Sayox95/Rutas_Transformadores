import type { Contexto } from './contexto';

/** Ruta accesible con cualquier sesión válida (lo propio del usuario). */
export const SOLO_SESION = 'solo_sesion' as const;
/** Ruta sin sesión (ingreso y solicitud de cuenta). */
export const PUBLICO = 'publico' as const;

export type Acceso = string[] | typeof SOLO_SESION | typeof PUBLICO;
export type Metodo = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
export type Manejar = (
  ctx: Contexto,
  params: Record<string, string>,
) => Promise<Response>;

export interface Ruta {
  metodo: Metodo;
  camino: string;
  acceso: Acceso;
  manejar: Manejar;
  /** Se permite aunque la contraseña sea temporal. */
  conPasswordTemporal?: boolean;
  patron: RegExp;
  nombres: string[];
}

/** Declara una ruta con su acceso: permisos, SOLO_SESION o PUBLICO. */
export function ruta(
  metodo: Metodo,
  camino: string,
  acceso: Acceso,
  manejar: Manejar,
  opciones: { conPasswordTemporal?: boolean } = {},
): Ruta {
  const nombres: string[] = [];
  const patron = new RegExp(
    '^' +
      camino.replace(/:([a-zA-Z_]+)/g, (_, n: string) => {
        nombres.push(n);
        return '([^/]+)';
      }) +
      '/?$',
  );
  return { metodo, camino, acceso, manejar, patron, nombres, ...opciones };
}

/** Busca la primera ruta que coincide; las fijas van antes que las de :id. */
export function buscarRuta(
  rutas: Ruta[],
  metodo: string,
  camino: string,
): { ruta: Ruta; params: Record<string, string> } | 'metodo' | null {
  let otroMetodo = false;
  for (const r of rutas) {
    const m = r.patron.exec(camino);
    if (!m) continue;
    if (r.metodo !== metodo) {
      otroMetodo = true;
      continue;
    }
    const params: Record<string, string> = {};
    r.nombres.forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1]!)));
    return { ruta: r, params };
  }
  return otroMetodo ? 'metodo' : null;
}
