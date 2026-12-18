import {
  esquemaAprobar,
  esquemaCuenta,
  esquemaEditarCuenta,
  esquemaListaUsuarios,
  esquemaMotivo,
  esquemaRol,
} from '../../../shared/esquemas';
import { ruta } from '../../plumbing/enrutador';
import { json, leerConsulta, leerJson } from '../../plumbing/http';
import {
  activarCuenta,
  aprobarCuenta,
  cerrarSesiones,
  crearCuenta,
  desactivarCuenta,
  editarCuenta,
  fichaCuenta,
  listarCuentas,
  rechazarCuenta,
  restablecerPassword,
} from './features/cuentas';
import {
  crearRol,
  editarRol,
  eliminarRol,
  listarRoles,
} from './features/roles';
import { PermisosUsuarios } from './permisos';

const BASE = '/api/v1/usuarios';
const G = [PermisosUsuarios.Gestionar];

// Las rutas de roles van antes de /:id.
export const rutasUsuarios = [
  ruta('GET', `${BASE}/roles`, G, async ctx => json(await listarRoles(ctx))),
  ruta('POST', `${BASE}/roles`, G, async ctx =>
    json(await crearRol(ctx, await leerJson(ctx.req, esquemaRol)), 201),
  ),
  ruta('PATCH', `${BASE}/roles/:codigo`, G, async (ctx, p) =>
    json(await editarRol(ctx, p.codigo!, await leerJson(ctx.req, esquemaRol))),
  ),
  ruta('POST', `${BASE}/roles/:codigo/eliminar`, G, async (ctx, p) =>
    json(
      await eliminarRol(ctx, p.codigo!, await leerJson(ctx.req, esquemaMotivo)),
    ),
  ),
  ruta('GET', BASE, G, async ctx =>
    json(await listarCuentas(ctx, leerConsulta(ctx.req, esquemaListaUsuarios))),
  ),
  ruta('POST', BASE, G, async ctx =>
    json(await crearCuenta(ctx, await leerJson(ctx.req, esquemaCuenta)), 201),
  ),
  ruta('GET', `${BASE}/:id`, G, async (ctx, p) =>
    json(await fichaCuenta(ctx, p.id!)),
  ),
  ruta('PATCH', `${BASE}/:id`, G, async (ctx, p) =>
    json(
      await editarCuenta(
        ctx,
        p.id!,
        await leerJson(ctx.req, esquemaEditarCuenta),
      ),
    ),
  ),
  ruta('POST', `${BASE}/:id/aprobar`, G, async (ctx, p) =>
    json(
      await aprobarCuenta(ctx, p.id!, await leerJson(ctx.req, esquemaAprobar)),
    ),
  ),
  ruta('POST', `${BASE}/:id/rechazar`, G, async (ctx, p) =>
    json(
      await rechazarCuenta(ctx, p.id!, await leerJson(ctx.req, esquemaMotivo)),
    ),
  ),
  ruta('POST', `${BASE}/:id/desactivar`, G, async (ctx, p) =>
    json(await desactivarCuenta(ctx, p.id!)),
  ),
  ruta('POST', `${BASE}/:id/activar`, G, async (ctx, p) =>
    json(await activarCuenta(ctx, p.id!)),
  ),
  ruta('POST', `${BASE}/:id/restablecer-password`, G, async (ctx, p) =>
    json(await restablecerPassword(ctx, p.id!)),
  ),
  ruta('POST', `${BASE}/:id/cerrar-sesiones`, G, async (ctx, p) =>
    json(await cerrarSesiones(ctx, p.id!)),
  ),
];
