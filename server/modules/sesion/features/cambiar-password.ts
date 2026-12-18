import type { DatosCambiarPassword } from '../../../../shared/esquemas';
import { sqlAuditoria } from '../../../plumbing/auditoria';
import { sesion, type Contexto } from '../../../plumbing/contexto';
import { hashPassword, verificarPassword } from '../../../plumbing/cripto';
import { ApiError } from '../../../plumbing/http';

/** Cambia la contraseña propia (pide la actual) y quita la marca de temporal. */
export async function cambiarPassword(
  ctx: Contexto,
  datos: DatosCambiarPassword,
) {
  const yo = sesion(ctx);
  const fila = await ctx.db
    .prepare(`SELECT hash_password FROM usuarios WHERE id = ?`)
    .bind(yo.id)
    .first<{ hash_password: string }>();
  if (!fila || !(await verificarPassword(datos.actual, fila.hash_password))) {
    throw new ApiError(400, 'La contraseña actual no es correcta');
  }
  const hash = await hashPassword(datos.nueva);
  await ctx.db.batch([
    ctx.db
      .prepare(
        `UPDATE usuarios SET hash_password = ?, debe_cambiar_password = 0, actualizado_en = ?
         WHERE id = ?`,
      )
      .bind(hash, ctx.ahora, yo.id),
    // Cierra las demás sesiones de la cuenta.
    ctx.db
      .prepare(`DELETE FROM sesiones WHERE usuario_id = ? AND token_hash <> ?`)
      .bind(yo.id, ctx.tokenHash ?? ''),
    sqlAuditoria(ctx, 'PasswordCambiada', 'utcd_rutas_usuarios', yo.id),
  ]);
  return { ok: true };
}
