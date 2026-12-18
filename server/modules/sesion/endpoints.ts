import {
  esquemaCambiarPassword,
  esquemaLogin,
  esquemaSolicitarCuenta,
} from '../../../shared/esquemas';
import { sesion } from '../../plumbing/contexto';
import { PUBLICO, ruta, SOLO_SESION } from '../../plumbing/enrutador';
import { json, leerJson } from '../../plumbing/http';
import { borrarCookie } from '../../plumbing/sesion';
import { cambiarPassword } from './features/cambiar-password';
import { login } from './features/login';
import { solicitarCuenta } from './features/solicitar-cuenta';

const BASE = '/api/v1/sesion';

export const rutasSesion = [
  ruta('POST', `${BASE}/login`, PUBLICO, async ctx =>
    json(await login(ctx, await leerJson(ctx.req, esquemaLogin))),
  ),
  ruta('POST', `${BASE}/solicitar-cuenta`, PUBLICO, async ctx =>
    json(
      await solicitarCuenta(
        ctx,
        await leerJson(ctx.req, esquemaSolicitarCuenta),
      ),
      201,
    ),
  ),
  // Solo sesión: los datos, permisos y roles propios.
  ruta('GET', `${BASE}/yo`, SOLO_SESION, async ctx => json(sesion(ctx)), {
    conPasswordTemporal: true,
  }),
  // Solo sesión: cierra la sesión propia (o todas con ?todas=1).
  ruta(
    'POST',
    `${BASE}/logout`,
    SOLO_SESION,
    async ctx => {
      const yo = sesion(ctx);
      const todas = new URL(ctx.req.url).searchParams.get('todas') === '1';
      await (
        todas
          ? ctx.db
              .prepare(`DELETE FROM sesiones WHERE usuario_id = ?`)
              .bind(yo.id)
          : ctx.db
              .prepare(`DELETE FROM sesiones WHERE token_hash = ?`)
              .bind(ctx.tokenHash ?? '')
      ).run();
      borrarCookie(ctx);
      return json({ ok: true });
    },
    { conPasswordTemporal: true },
  ),
  // Solo sesión: cambia la contraseña propia.
  ruta(
    'POST',
    `${BASE}/cambiar-password`,
    SOLO_SESION,
    async ctx =>
      json(
        await cambiarPassword(
          ctx,
          await leerJson(ctx.req, esquemaCambiarPassword),
        ),
      ),
    { conPasswordTemporal: true },
  ),
];
