import type { z } from 'zod';

/** Error de regla o validación que la API devuelve como [{ message }]. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const noEncontrado = (que = 'Registro') =>
  new ApiError(404, `${que} no encontrado`);

export const conflicto = () =>
  new ApiError(409, 'Otro usuario actualizó el registro. Vuelva a cargarlo.');

/** Respuesta JSON con el DTO directo (contrato de TI). */
export function json(
  datos: unknown,
  status = 200,
  cabeceras: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(datos), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...cabeceras,
    },
  });
}

/** Respuesta de error con la forma de TI: lista de mensajes. */
export function errores(status: number, mensajes: string[]): Response {
  return json(
    mensajes.map(message => ({ message })),
    status,
  );
}

/** Tope del cuerpo: el pedido más grande (matriz de 100 puntos) ronda 5 KB. */
export const MAX_CUERPO = 64 * 1024;

const muyGrande = () => new ApiError(413, 'La petición es demasiado grande');

/** Lee el cuerpo sin pasar del tope, para no validar listas enormes. */
async function leerTexto(req: Request): Promise<string> {
  if (Number(req.headers.get('Content-Length') ?? 0) > MAX_CUERPO)
    throw muyGrande();
  if (!req.body) return '';
  const lector = req.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_CUERPO) {
      await lector.cancel();
      throw muyGrande();
    }
    partes.push(value);
  }
  const todo = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    todo.set(p, i);
    i += p.byteLength;
  }
  return new TextDecoder().decode(todo);
}

/** Lee el cuerpo JSON y lo valida con el esquema; si no cumple, 400. */
export async function leerJson<T extends z.ZodTypeAny>(
  req: Request,
  esquema: T,
): Promise<z.infer<T>> {
  const texto = await leerTexto(req);
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    throw new ApiError(400, 'Cuerpo de la petición no válido');
  }
  return validar(cuerpo, esquema);
}

/** Lee los parámetros de la URL y los valida con el esquema. */
export function leerConsulta<T extends z.ZodTypeAny>(
  req: Request,
  esquema: T,
): z.infer<T> {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  return validar(params, esquema);
}

function validar<T extends z.ZodTypeAny>(datos: unknown, esquema: T) {
  const r = esquema.safeParse(datos);
  if (!r.success) {
    const mensajes = r.error.issues.map(i =>
      i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message,
    );
    throw new ValidacionError(mensajes);
  }
  return r.data as z.infer<T>;
}

/** Varios mensajes de validación juntos. */
export class ValidacionError extends ApiError {
  constructor(public readonly mensajes: string[]) {
    super(400, mensajes[0] ?? 'Datos no válidos');
  }
}

/** Lista paginada con la forma de TI. */
export interface Pagina<T> {
  data: T[];
  currentPage: number;
  pageCount: number;
  pageSize: number;
  rowCount: number;
}

export function pagina<T>(
  data: T[],
  currentPage: number,
  pageSize: number,
  rowCount: number,
): Pagina<T> {
  return {
    data,
    currentPage,
    pageSize,
    rowCount,
    pageCount: Math.max(1, Math.ceil(rowCount / pageSize)),
  };
}
