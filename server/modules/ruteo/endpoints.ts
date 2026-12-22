import { esquemaMatriz, esquemaTrazado } from '../../../shared/esquemas';
import { ruta } from '../../plumbing/enrutador';
import { json, leerJson } from '../../plumbing/http';
import { diagnostico, matriz, trazado } from './features/ruteo';
import { PermisosRutas, PermisosUsuarios } from './permisos';

const BASE = '/api/v1/ruteo';

export const rutasRuteo = [
  ruta('POST', `${BASE}/matriz`, [PermisosRutas.Generar], async ctx =>
    json(await matriz(ctx, await leerJson(ctx.req, esquemaMatriz))),
  ),
  ruta('POST', `${BASE}/trazado`, [PermisosRutas.Generar], async ctx =>
    json(await trazado(ctx, await leerJson(ctx.req, esquemaTrazado))),
  ),
  // Solo administradores: se abre en el navegador para revisar el motor.
  ruta('GET', `${BASE}/diagnostico`, [PermisosUsuarios.Gestionar], async ctx =>
    json(await diagnostico(ctx)),
  ),
];
