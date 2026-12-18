import type { DatosRutasGeneradas } from '../../../../shared/esquemas';
import { sqlAuditoria } from '../../../plumbing/auditoria';
import { sesion, type Contexto } from '../../../plumbing/contexto';

/**
 * Anota que la cuenta generó rutas: solo cantidades. El archivo y sus datos
 * nunca llegan al servidor.
 */
export async function registrarGeneracion(
  ctx: Contexto,
  datos: DatosRutasGeneradas,
) {
  const id = crypto.randomUUID();
  await sqlAuditoria(ctx, 'RutasGeneradas', 'utcd_rutas_rutas', id, null, {
    ...datos,
    cuenta: sesion(ctx).usuario,
  }).run();
  return { id };
}
