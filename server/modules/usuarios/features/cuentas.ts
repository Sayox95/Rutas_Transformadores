import { PAGINA } from '../../../../shared/constantes';
import type {
  DatosAprobar,
  DatosCuenta,
  DatosEditarCuenta,
  DatosMotivo,
} from '../../../../shared/esquemas';
import { sqlAuditoria } from '../../../plumbing/auditoria';
import { sesion, type Contexto } from '../../../plumbing/contexto';
import { hashPassword, passwordTemporal } from '../../../plumbing/cripto';
import {
  ApiError,
  conflicto,
  noEncontrado,
  pagina,
} from '../../../plumbing/http';
import { usuarioDeCorreo } from '../../../plumbing/sesion';
import { protegerGestion, validarRoles } from '../reglas';

const MODULO = 'utcd_rutas_usuarios';

interface FilaCuenta {
  id: string;
  usuario: string;
  correo: string;
  nombre: string;
  telefono: string;
  estado: string;
  debe_cambiar_password: number;
  motivo_rechazo: string | null;
  creado_en: string;
  ultimo_ingreso_en: string | null;
  roles: string | null;
}

const COLUMNAS = `u.id, u.usuario, u.correo, u.nombre, u.telefono, u.estado,
  u.debe_cambiar_password, u.motivo_rechazo, u.creado_en, u.ultimo_ingreso_en,
  (SELECT json_group_array(json_object('codigo', r.codigo, 'nombre', r.nombre))
     FROM usuario_roles ur JOIN roles r ON r.codigo = ur.rol_codigo
     WHERE ur.usuario_id = u.id AND r.eliminado_en IS NULL) AS roles`;

function dto(f: FilaCuenta) {
  return {
    id: f.id,
    usuario: f.usuario,
    correo: f.correo,
    nombre: f.nombre,
    telefono: f.telefono,
    estado: f.estado,
    debeCambiarPassword: f.debe_cambiar_password === 1,
    motivoRechazo: f.motivo_rechazo,
    creadoEn: f.creado_en,
    ultimoIngresoEn: f.ultimo_ingreso_en,
    roles: JSON.parse(f.roles ?? '[]') as { codigo: string; nombre: string }[],
  };
}

/** Cuentas paginadas: pendientes primero, con búsqueda y filtro de estado. */
export async function listarCuentas(
  ctx: Contexto,
  filtro: { page: number; pageSize: number; buscar: string; estado: string },
) {
  const pageSize = Math.min(filtro.pageSize, PAGINA.maximo);
  const condiciones: string[] = ['1 = 1'];
  const params: unknown[] = [];
  if (filtro.buscar) {
    condiciones.push(
      `(u.nombre LIKE ? OR u.usuario LIKE ? OR u.correo LIKE ?)`,
    );
    const b = `%${filtro.buscar}%`;
    params.push(b, b, b);
  }
  const estados = filtro.estado.split(',').filter(Boolean);
  if (estados.length) {
    condiciones.push(`u.estado IN (${estados.map(() => '?').join(',')})`);
    params.push(...estados);
  }
  const donde = condiciones.join(' AND ');
  const [total, filas] = await ctx.db.batch([
    ctx.db
      .prepare(`SELECT COUNT(*) AS n FROM usuarios u WHERE ${donde}`)
      .bind(...params),
    ctx.db
      .prepare(
        `SELECT ${COLUMNAS} FROM usuarios u WHERE ${donde}
         ORDER BY (u.estado = 'pendiente') DESC, u.nombre LIMIT ? OFFSET ?`,
      )
      .bind(...params, pageSize, (filtro.page - 1) * pageSize),
  ]);
  return pagina(
    (filas!.results as unknown as FilaCuenta[]).map(dto),
    filtro.page,
    pageSize,
    (total!.results[0] as { n: number }).n,
  );
}

async function cuenta(ctx: Contexto, id: string) {
  const f = await ctx.db
    .prepare(`SELECT ${COLUMNAS} FROM usuarios u WHERE u.id = ?`)
    .bind(id)
    .first<FilaCuenta>();
  if (!f) throw noEncontrado('Cuenta');
  return dto(f);
}

/** Ficha de la cuenta: datos, sesiones abiertas e historial. */
export async function fichaCuenta(ctx: Contexto, id: string) {
  const datos = await cuenta(ctx, id);
  const [sesiones, historial] = await ctx.db.batch([
    ctx.db
      .prepare(
        `SELECT creado_en, expira_en FROM sesiones WHERE usuario_id = ? AND expira_en > ?
         ORDER BY creado_en DESC LIMIT 20`,
      )
      .bind(id, ctx.ahora),
    ctx.db
      .prepare(
        `SELECT evento, usuario, en, antes, despues FROM auditoria
         WHERE modulo = ? AND registro_id = ? ORDER BY en DESC LIMIT 50`,
      )
      .bind(MODULO, id),
  ]);
  return {
    ...datos,
    sesiones: (
      sesiones!.results as { creado_en: string; expira_en: string }[]
    ).map(s => ({ creadoEn: s.creado_en, expiraEn: s.expira_en })),
    historial: (
      historial!.results as {
        evento: string;
        usuario: string;
        en: string;
        antes: string | null;
        despues: string | null;
      }[]
    ).map(h => ({
      evento: h.evento,
      usuario: h.usuario,
      en: h.en,
      antes: h.antes ? JSON.parse(h.antes) : null,
      despues: h.despues ? JSON.parse(h.despues) : null,
    })),
  };
}

const sqlRoles = (ctx: Contexto, id: string, roles: string[]) => [
  ctx.db.prepare(`DELETE FROM usuario_roles WHERE usuario_id = ?`).bind(id),
  ...roles.map(r =>
    ctx.db
      .prepare(
        `INSERT INTO usuario_roles (usuario_id, rol_codigo) VALUES (?, ?)`,
      )
      .bind(id, r),
  ),
];

/** Alta de una cuenta activa; devuelve la contraseña temporal una sola vez. */
export async function crearCuenta(ctx: Contexto, datos: DatosCuenta) {
  const roles = await validarRoles(ctx.db, datos.roles);
  const usuario = usuarioDeCorreo(datos.correo);
  if (!/^[a-z0-9._-]+$/.test(usuario))
    throw new ApiError(400, 'Correo no válido');
  const existe = await ctx.db
    .prepare(`SELECT 1 FROM usuarios WHERE correo = ? OR usuario = ?`)
    .bind(datos.correo, usuario)
    .first();
  if (existe) throw new ApiError(400, 'Ya existe una cuenta con ese correo');
  const id = crypto.randomUUID();
  const temporal = passwordTemporal();
  await ctx.db.batch([
    ctx.db
      .prepare(
        `INSERT INTO usuarios (id, usuario, correo, nombre, telefono, hash_password, estado,
           debe_cambiar_password, creado_en, actualizado_en)
         VALUES (?, ?, ?, ?, ?, ?, 'activa', 1, ?, ?)`,
      )
      .bind(
        id,
        usuario,
        datos.correo,
        datos.nombre,
        datos.telefono,
        await hashPassword(temporal),
        ctx.ahora,
        ctx.ahora,
      ),
    ...sqlRoles(ctx, id, roles),
    sqlAuditoria(ctx, 'CuentaCreada', MODULO, id, null, {
      usuario,
      correo: datos.correo,
      nombre: datos.nombre,
      roles,
    }),
  ]);
  return { id, usuario, passwordTemporal: temporal };
}

/** Corrige nombre, teléfono y roles (el usuario no cambia). */
export async function editarCuenta(
  ctx: Contexto,
  id: string,
  datos: DatosEditarCuenta,
) {
  const yo = sesion(ctx);
  const antes = await cuenta(ctx, id);
  const roles = await validarRoles(ctx.db, datos.roles);
  if (antes.estado === 'activa') {
    await protegerGestion(ctx.db, yo.id, { rolesDe: { usuarioId: id, roles } });
  }
  await ctx.db.batch([
    ctx.db
      .prepare(
        `UPDATE usuarios SET nombre = ?, telefono = ?, actualizado_en = ? WHERE id = ?`,
      )
      .bind(datos.nombre, datos.telefono, ctx.ahora, id),
    ...sqlRoles(ctx, id, roles),
    sqlAuditoria(
      ctx,
      'CuentaEditada',
      MODULO,
      id,
      {
        nombre: antes.nombre,
        telefono: antes.telefono,
        roles: antes.roles.map(r => r.codigo),
      },
      { nombre: datos.nombre, telefono: datos.telefono, roles },
    ),
  ]);
  return cuenta(ctx, id);
}

/** Aprueba una solicitud pendiente o rechazada con sus roles. */
export async function aprobarCuenta(
  ctx: Contexto,
  id: string,
  datos: DatosAprobar,
) {
  const roles = await validarRoles(ctx.db, datos.roles);
  const porAprobar = `EXISTS (SELECT 1 FROM usuarios WHERE id = ? AND estado IN ('pendiente', 'rechazada'))`;
  const resultados = await ctx.db.batch([
    ctx.db
      .prepare(
        `DELETE FROM usuario_roles WHERE usuario_id = ? AND ${porAprobar}`,
      )
      .bind(id, id),
    ...roles.map(r =>
      ctx.db
        .prepare(
          `INSERT INTO usuario_roles (usuario_id, rol_codigo) SELECT ?, ? WHERE ${porAprobar}`,
        )
        .bind(id, r, id),
    ),
    ctx.db
      .prepare(
        `UPDATE usuarios SET estado = 'activa', motivo_rechazo = NULL, actualizado_en = ?
         WHERE id = ? AND estado IN ('pendiente', 'rechazada')`,
      )
      .bind(ctx.ahora, id),
    sqlAuditoria(
      ctx,
      'CuentaAprobada',
      MODULO,
      id,
      null,
      { roles },
      {
        sql: `changes() > 0`,
        params: [],
      },
    ),
  ]);
  if (!resultados[resultados.length - 2]!.meta.changes) throw conflicto();
  return cuenta(ctx, id);
}

/** Rechaza una solicitud con motivo; la cuenta queda. */
export async function rechazarCuenta(
  ctx: Contexto,
  id: string,
  datos: DatosMotivo,
) {
  const [r] = await ctx.db.batch([
    ctx.db
      .prepare(
        `UPDATE usuarios SET estado = 'rechazada', motivo_rechazo = ?, actualizado_en = ?
         WHERE id = ? AND estado = 'pendiente'`,
      )
      .bind(datos.motivo, ctx.ahora, id),
    sqlAuditoria(ctx, 'CuentaRechazada', MODULO, id, null, datos, {
      sql: `changes() > 0`,
      params: [],
    }),
  ]);
  if (!r!.meta.changes) throw conflicto();
  return cuenta(ctx, id);
}

/** Desactiva una cuenta activa y cierra sus sesiones. */
export async function desactivarCuenta(ctx: Contexto, id: string) {
  const yo = sesion(ctx);
  if (id === yo.id)
    throw new ApiError(400, 'No puede desactivar su propia cuenta');
  await protegerGestion(ctx.db, yo.id, { inactiva: id });
  const [r] = await ctx.db.batch([
    ctx.db
      .prepare(
        `UPDATE usuarios SET estado = 'inactiva', actualizado_en = ? WHERE id = ? AND estado = 'activa'`,
      )
      .bind(ctx.ahora, id),
    sqlAuditoria(ctx, 'CuentaDesactivada', MODULO, id, null, null, {
      sql: `changes() > 0`,
      params: [],
    }),
    ctx.db.prepare(`DELETE FROM sesiones WHERE usuario_id = ?`).bind(id),
  ]);
  if (!r!.meta.changes) throw conflicto();
  return cuenta(ctx, id);
}

/** Vuelve a activar una cuenta inactiva. */
export async function activarCuenta(ctx: Contexto, id: string) {
  const [r] = await ctx.db.batch([
    ctx.db
      .prepare(
        `UPDATE usuarios SET estado = 'activa', actualizado_en = ? WHERE id = ? AND estado = 'inactiva'
           AND EXISTS (SELECT 1 FROM usuario_roles WHERE usuario_id = ?)`,
      )
      .bind(ctx.ahora, id, id),
    sqlAuditoria(ctx, 'CuentaActivada', MODULO, id, null, null, {
      sql: `changes() > 0`,
      params: [],
    }),
  ]);
  if (!r!.meta.changes) throw conflicto();
  return cuenta(ctx, id);
}

/** Da una contraseña temporal nueva y cierra las sesiones de la cuenta. */
export async function restablecerPassword(ctx: Contexto, id: string) {
  await cuenta(ctx, id);
  const temporal = passwordTemporal();
  await ctx.db.batch([
    ctx.db
      .prepare(
        `UPDATE usuarios SET hash_password = ?, debe_cambiar_password = 1, actualizado_en = ?
         WHERE id = ?`,
      )
      .bind(await hashPassword(temporal), ctx.ahora, id),
    ctx.db.prepare(`DELETE FROM sesiones WHERE usuario_id = ?`).bind(id),
    ctx.db
      .prepare(
        `DELETE FROM intentos_login WHERE clave IN (SELECT usuario FROM usuarios WHERE id = ?)`,
      )
      .bind(id),
    sqlAuditoria(ctx, 'PasswordRestablecida', MODULO, id),
  ]);
  return { passwordTemporal: temporal };
}

/** Cierra todas las sesiones de la cuenta. */
export async function cerrarSesiones(ctx: Contexto, id: string) {
  await cuenta(ctx, id);
  await ctx.db.batch([
    ctx.db.prepare(`DELETE FROM sesiones WHERE usuario_id = ?`).bind(id),
    sqlAuditoria(ctx, 'SesionesCerradas', MODULO, id),
  ]);
  return { ok: true };
}
