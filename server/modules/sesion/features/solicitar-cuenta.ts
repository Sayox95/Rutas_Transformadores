import type { DatosSolicitarCuenta } from '../../../../shared/esquemas';
import { sqlAuditoria } from '../../../plumbing/auditoria';
import type { Contexto } from '../../../plumbing/contexto';
import { hashPassword } from '../../../plumbing/cripto';
import { ApiError } from '../../../plumbing/http';
import { usuarioDeCorreo } from '../../../plumbing/sesion';

/**
 * Crea una cuenta pendiente, sin roles. Si la anterior con ese correo fue
 * rechazada, la reutiliza para no duplicar el usuario del SSO.
 */
export async function solicitarCuenta(
  ctx: Contexto,
  datos: DatosSolicitarCuenta,
) {
  const usuario = usuarioDeCorreo(datos.correo);
  if (!/^[a-z0-9._-]+$/.test(usuario)) {
    throw new ApiError(400, 'Correo no válido');
  }
  const existente = await ctx.db
    .prepare(`SELECT id, estado FROM usuarios WHERE correo = ? OR usuario = ?`)
    .bind(datos.correo, usuario)
    .first<{ id: string; estado: string }>();
  const hash = await hashPassword(datos.password);

  if (existente && existente.estado !== 'rechazada') {
    throw new ApiError(400, 'Ya existe una cuenta con ese correo');
  }
  const id = existente?.id ?? crypto.randomUUID();
  const sql = existente
    ? ctx.db
        .prepare(
          `UPDATE usuarios SET nombre = ?, telefono = ?, hash_password = ?, estado = 'pendiente',
             motivo_rechazo = NULL, actualizado_en = ? WHERE id = ? AND estado = 'rechazada'`,
        )
        .bind(datos.nombre, datos.telefono, hash, ctx.ahora, id)
    : ctx.db
        .prepare(
          `INSERT INTO usuarios (id, usuario, correo, nombre, telefono, hash_password, estado,
             debe_cambiar_password, creado_en, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, 'pendiente', 0, ?, ?)`,
        )
        .bind(
          id,
          usuario,
          datos.correo,
          datos.nombre,
          datos.telefono,
          hash,
          ctx.ahora,
          ctx.ahora,
        );

  await ctx.db.batch([
    sql,
    sqlAuditoria(ctx, 'CuentaSolicitada', 'utcd_rutas_usuarios', id, null, {
      usuario,
      correo: datos.correo,
    }),
  ]);
  return { usuario };
}
