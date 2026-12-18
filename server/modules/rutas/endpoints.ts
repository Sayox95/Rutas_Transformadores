import { esquemaRutasGeneradas } from '../../../shared/esquemas';
import { ruta } from '../../plumbing/enrutador';
import { json, leerJson } from '../../plumbing/http';
import { registrarGeneracion } from './features/registrar-generacion';
import { PermisosRutas } from './permisos';

export const rutasRutas = [
  ruta('POST', '/api/v1/rutas/generadas', [PermisosRutas.Generar], async ctx =>
    json(
      await registrarGeneracion(
        ctx,
        await leerJson(ctx.req, esquemaRutasGeneradas),
      ),
      201,
    ),
  ),
];
