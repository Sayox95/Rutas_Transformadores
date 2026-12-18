/** Error devuelto por la API con sus mensajes. */
export class ErrorApi extends Error {
  constructor(
    public readonly status: number,
    public readonly mensajes: string[],
  ) {
    super(mensajes[0] ?? 'Error');
  }
}

type Oyente = (e: ErrorApi) => void;
const oyentes = new Set<Oyente>();

/** El layout escucha los errores para mostrarlos (como el interceptor de TI). */
export function alFallar(o: Oyente) {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
}

let alVencerSesion: () => void = () => {};
export function alTerminarSesion(f: () => void) {
  alVencerSesion = f;
}

/**
 * Cliente HTTP común: JSON, cookie de sesión y errores con la forma de TI.
 * Con `silencioso` el error no se muestra solo (la pantalla lo maneja).
 */
export async function http<T>(
  metodo: string,
  url: string,
  cuerpo?: unknown,
  opciones: { silencioso?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, {
      method: metodo,
      credentials: 'same-origin',
      headers:
        cuerpo === undefined ? {} : { 'Content-Type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: opciones.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    const err = new ErrorApi(0, [
      'Sin conexión. Revise su red e intente de nuevo.',
    ]);
    if (!opciones.silencioso) oyentes.forEach(o => o(err));
    throw err;
  }
  const texto = await r.text();
  const datos = texto ? JSON.parse(texto) : null;
  if (!r.ok) {
    const mensajes = Array.isArray(datos)
      ? datos.map((d: { message: string }) => d.message)
      : ['Error inesperado'];
    const err = new ErrorApi(r.status, mensajes);
    if (r.status === 401 && !url.endsWith('/sesion/login')) alVencerSesion();
    else if (!opciones.silencioso) oyentes.forEach(o => o(err));
    throw err;
  }
  return datos as T;
}

export const get = <T>(url: string) => http<T>('GET', url);
export const post = <T>(url: string, cuerpo: unknown = {}) =>
  http<T>('POST', url, cuerpo);
export const patch = <T>(url: string, cuerpo: unknown) =>
  http<T>('PATCH', url, cuerpo);

/** Lista paginada con la forma de TI. */
export interface Pagina<T> {
  data: T[];
  currentPage: number;
  pageCount: number;
  pageSize: number;
  rowCount: number;
}
