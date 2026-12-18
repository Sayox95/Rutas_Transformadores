import { rutasRuteo } from './modules/ruteo/endpoints';
import { rutasRutas } from './modules/rutas/endpoints';
import { rutasSesion } from './modules/sesion/endpoints';
import { rutasUsuarios } from './modules/usuarios/endpoints';
import type { Contexto, Env } from './plumbing/contexto';
import { buscarRuta, PUBLICO, SOLO_SESION } from './plumbing/enrutador';
import { asegurarEsquema } from './plumbing/esquema';
import { ApiError, errores, ValidacionError } from './plumbing/http';
import { resolverSesion } from './plumbing/sesion';

const RUTAS = [...rutasSesion, ...rutasUsuarios, ...rutasRuteo, ...rutasRutas];

/**
 * Atiende un pedido a /api: deja la base al día, resuelve la sesión, revisa el
 * acceso declarado de la ruta y responde con el contrato de TI.
 */
export async function manejarPeticion(
  req: Request,
  env: Env,
  esperar: (p: Promise<unknown>) => void = () => {},
): Promise<Response> {
  const ahora = new Date().toISOString();
  const ctx: Contexto = {
    env,
    db: env.DB,
    req,
    ahora,
    usuario: null,
    tokenHash: null,
    cabeceras: new Headers(),
    esperar,
  };
  let respuesta: Response;
  try {
    respuesta = await atender(ctx);
  } catch (e) {
    if (e instanceof ValidacionError) respuesta = errores(400, e.mensajes);
    else if (e instanceof ApiError) respuesta = errores(e.status, [e.message]);
    else {
      console.error('Error no controlado', e instanceof Error ? e.message : e);
      respuesta = errores(500, ['Error interno. Intente de nuevo.']);
    }
  }
  const final = new Response(respuesta.body, respuesta);
  ctx.cabeceras.forEach((v, k) => final.headers.append(k, v));
  final.headers.set('X-Servidor-Ahora', ahora);
  final.headers.set('X-Content-Type-Options', 'nosniff');
  return final;
}

async function atender(ctx: Contexto): Promise<Response> {
  const url = new URL(ctx.req.url);
  const encontrada = buscarRuta(RUTAS, ctx.req.method, url.pathname);
  if (encontrada === null) throw new ApiError(404, 'Ruta no encontrada');
  if (encontrada === 'metodo') throw new ApiError(405, 'Método no permitido');
  const { ruta, params } = encontrada;

  // Pedidos que cambian algo solo desde el mismo sitio (protección CSRF).
  if (ctx.req.method !== 'GET') {
    const origen = ctx.req.headers.get('Origin');
    if (origen && origen !== url.origin) {
      throw new ApiError(403, 'Origen no permitido');
    }
  }

  await asegurarEsquema(ctx.db, ctx.ahora);

  if (ruta.acceso !== PUBLICO) {
    await resolverSesion(ctx);
    if (!ctx.usuario) {
      throw new ApiError(
        401,
        'Su sesión terminó. Ingrese de nuevo para continuar.',
      );
    }
    if (ctx.usuario.debeCambiarPassword && !ruta.conPasswordTemporal) {
      throw new ApiError(403, 'Debe cambiar su contraseña temporal');
    }
    if (ruta.acceso !== SOLO_SESION) {
      const permisos = ctx.usuario.permisos;
      if (!ruta.acceso.some(p => permisos.includes(p))) {
        throw new ApiError(403, 'No tiene permiso para esta acción');
      }
    }
  }
  return ruta.manejar(ctx, params);
}
