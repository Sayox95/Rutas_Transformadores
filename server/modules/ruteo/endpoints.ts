import { esquemaMatriz, esquemaTrazado } from '../../../shared/esquemas';
import { ruta } from '../../plumbing/enrutador';
import { json, leerJson } from '../../plumbing/http';
import { matriz, trazado } from './features/ruteo';
import { PermisosRutas } from './permisos';

const BASE = '/api/v1/ruteo';

export const rutasRuteo = [
  ruta('POST', `${BASE}/matriz`, [PermisosRutas.Generar], async ctx =>
    json(await matriz(ctx, await leerJson(ctx.req, esquemaMatriz))),
  ),
  ruta('POST', `${BASE}/trazado`, [PermisosRutas.Generar], async ctx =>
    json(await trazado(ctx, await leerJson(ctx.req, esquemaTrazado))),
  ),
];
