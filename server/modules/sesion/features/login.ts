import type { DatosLogin } from '../../../../shared/esquemas';
import type { Contexto } from '../../../plumbing/contexto';
import { verificarPassword } from '../../../plumbing/cripto';
import { ApiError } from '../../../plumbing/http';
import { cargarUsuarioPorId, crearSesion } from '../../../plumbing/sesion';

const MAX_FALLOS = 5;
const VENTANA_MS = 15 * 60_000;
const BLOQUEO_MS = 15 * 60_000;
const MENSAJE = 'Usuario o contraseña incorrectos';

/**
 * Valida usuario y contraseña, aplica el límite de intentos y crea la sesión.
 * Se acepta el usuario o el correo.
 */
export async function login(ctx: Contexto, datos: DatosLogin) {
  const clave = datos.usuario.trim().toLowerCase();
  const ahoraMs = Date.parse(ctx.ahora);
  const intento = await ctx.db
    .prepare(
      `SELECT fallos, desde, bloqueado_hasta FROM intentos_login WHERE clave = ?`,
    )
    .bind(clave)
    .first<{ fallos: number; desde: string; bloqueado_hasta: string | null }>();
  if (
    intento?.bloqueado_hasta &&
    Date.parse(intento.bloqueado_hasta) > ahoraMs
  ) {
    throw new ApiError(429, 'Demasiados intentos. Espere 15 minutos.');
  }

  const fila = await ctx.db
    .prepare(
      `SELECT id, hash_password, estado FROM usuarios WHERE usuario = ? OR correo = ?`,
    )
    .bind(clave, clave)
    .first<{ id: string; hash_password: string; estado: string }>();
  const valido =
    fila !== null &&
    (await verificarPassword(datos.password, fila.hash_password));

  if (!valido) {
    const reinicia =
      !intento || ahoraMs - Date.parse(intento.desde) > VENTANA_MS;
    const fallos = reinicia ? 1 : intento.fallos + 1;
    const bloqueado =
      fallos >= MAX_FALLOS
        ? new Date(ahoraMs + BLOQUEO_MS).toISOString()
        : null;
    await ctx.db
      .prepare(
        `INSERT INTO intentos_login (clave, fallos, desde, bloqueado_hasta) VALUES (?, ?, ?, ?)
         ON CONFLICT(clave) DO UPDATE SET fallos = excluded.fallos,
           desde = excluded.desde, bloqueado_hasta = excluded.bloqueado_hasta`,
      )
      .bind(clave, fallos, reinicia ? ctx.ahora : intento.desde, bloqueado)
      .run();
    throw new ApiError(400, MENSAJE);
  }

  if (fila.estado === 'pendiente') {
    throw new ApiError(
      400,
      'Su solicitud de cuenta está pendiente de aprobación',
    );
  }
  if (fila.estado !== 'activa') {
    throw new ApiError(400, 'Cuenta sin acceso. Consulte al administrador.');
  }

  await ctx.db.batch([
    await crearSesion(ctx, fila.id),
    ctx.db
      .prepare(`UPDATE usuarios SET ultimo_ingreso_en = ? WHERE id = ?`)
      .bind(ctx.ahora, fila.id),
    ctx.db.prepare(`DELETE FROM intentos_login WHERE clave = ?`).bind(clave),
  ]);
  return cargarUsuarioPorId(ctx.db, fila.id);
}
