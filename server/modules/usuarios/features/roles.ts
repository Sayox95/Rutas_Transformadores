import type { DatosMotivo, DatosRol } from '../../../../shared/esquemas';
import { TODOS_LOS_PERMISOS } from '../../../../shared/permisos';
import { sqlAuditoria } from '../../../plumbing/auditoria';
import { sesion, type Contexto } from '../../../plumbing/contexto';
import { ApiError, conflicto, noEncontrado } from '../../../plumbing/http';
import { codigoDeRol, protegerGestion } from '../reglas';

const MODULO = 'utcd_rutas_usuarios';

/** Roles no eliminados con sus permisos y cuántas cuentas los tienen. */
export async function listarRoles(ctx: Contexto) {
  const [roles, permisos] = await ctx.db.batch([
    ctx.db.prepare(
      `SELECT r.codigo, r.nombre, r.descripcion, r.sistema,
         (SELECT COUNT(*) FROM usuario_roles ur JOIN usuarios u ON u.id = ur.usuario_id
          WHERE ur.rol_codigo = r.codigo AND u.estado = 'activa') AS cuentas_activas,
         (SELECT COUNT(*) FROM usuario_roles ur WHERE ur.rol_codigo = r.codigo) AS cuentas
       FROM roles r WHERE r.eliminado_en IS NULL ORDER BY r.sistema DESC, r.nombre`,
    ),
    ctx.db.prepare(`SELECT rol_codigo, permiso_codigo FROM rol_permisos`),
  ]);
  const porRol = new Map<string, string[]>();
  for (const p of permisos!.results as {
    rol_codigo: string;
    permiso_codigo: string;
  }[]) {
    porRol.set(p.rol_codigo, [
      ...(porRol.get(p.rol_codigo) ?? []),
      p.permiso_codigo,
    ]);
  }
  return (
    roles!.results as {
      codigo: string;
      nombre: string;
      descripcion: string;
      sistema: number;
      cuentas_activas: number;
      cuentas: number;
    }[]
  ).map(r => ({
    codigo: r.codigo,
    nombre: r.nombre,
    descripcion: r.descripcion,
    sistema: r.sistema === 1,
    cuentasActivas: r.cuentas_activas,
    cuentas: r.cuentas,
    permisos: porRol.get(r.codigo) ?? [],
  }));
}

function validarPermisos(permisos: string[]) {
  const unicos = [...new Set(permisos)];
  if (unicos.some(p => !TODOS_LOS_PERMISOS.includes(p))) {
    throw new ApiError(400, 'Hay permisos que no existen');
  }
  return unicos;
}

async function nombreLibre(ctx: Contexto, nombre: string, excepto = '') {
  const otro = await ctx.db
    .prepare(
      `SELECT 1 FROM roles WHERE nombre = ? COLLATE NOCASE AND eliminado_en IS NULL AND codigo <> ?`,
    )
    .bind(nombre, excepto)
    .first();
  if (otro) throw new ApiError(400, 'Ya existe un rol con ese nombre');
}

/** Crea un rol propio; su código sale del nombre y no cambia al renombrarlo. */
export async function crearRol(ctx: Contexto, datos: DatosRol) {
  const permisos = validarPermisos(datos.permisos);
  await nombreLibre(ctx, datos.nombre);
  const todos = await ctx.db
    .prepare(`SELECT codigo FROM roles`)
    .all<{ codigo: string }>();
  const codigo = codigoDeRol(
    datos.nombre,
    new Set(todos.results.map(r => r.codigo)),
  );
  await ctx.db.batch([
    ctx.db
      .prepare(
        `INSERT INTO roles (codigo, nombre, descripcion, sistema, creado_en) VALUES (?, ?, ?, 0, ?)`,
      )
      .bind(codigo, datos.nombre, datos.descripcion, ctx.ahora),
    ...permisos.map(p =>
      ctx.db
        .prepare(
          `INSERT INTO rol_permisos (rol_codigo, permiso_codigo) VALUES (?, ?)`,
        )
        .bind(codigo, p),
    ),
    sqlAuditoria(ctx, 'RolCreado', MODULO, codigo, null, {
      ...datos,
      permisos,
    }),
  ]);
  return { codigo };
}

async function rolPropio(ctx: Contexto, codigo: string) {
  const rol = await ctx.db
    .prepare(
      `SELECT codigo, nombre, descripcion, sistema FROM roles WHERE codigo = ? AND eliminado_en IS NULL`,
    )
    .bind(codigo)
    .first<{
      codigo: string;
      nombre: string;
      descripcion: string;
      sistema: number;
    }>();
  if (!rol) throw noEncontrado('Rol');
  if (rol.sistema === 1)
    throw new ApiError(422, 'Rol del sistema: no se modifica.');
  return rol;
}

/** Edita nombre, descripción y permisos de un rol propio. */
export async function editarRol(
  ctx: Contexto,
  codigo: string,
  datos: DatosRol,
) {
  const yo = sesion(ctx);
  const antes = await rolPropio(ctx, codigo);
  const permisos = validarPermisos(datos.permisos);
  await nombreLibre(ctx, datos.nombre, codigo);
  await protegerGestion(ctx.db, yo.id, {
    permisosDe: { rol: codigo, permisos },
  });
  await ctx.db.batch([
    ctx.db
      .prepare(`UPDATE roles SET nombre = ?, descripcion = ? WHERE codigo = ?`)
      .bind(datos.nombre, datos.descripcion, codigo),
    ctx.db
      .prepare(`DELETE FROM rol_permisos WHERE rol_codigo = ?`)
      .bind(codigo),
    ...permisos.map(p =>
      ctx.db
        .prepare(
          `INSERT INTO rol_permisos (rol_codigo, permiso_codigo) VALUES (?, ?)`,
        )
        .bind(codigo, p),
    ),
    sqlAuditoria(ctx, 'RolEditado', MODULO, codigo, antes, {
      ...datos,
      permisos,
    }),
  ]);
  return { codigo };
}

/** Marca eliminado un rol propio, solo si ninguna cuenta lo tiene. */
export async function eliminarRol(
  ctx: Contexto,
  codigo: string,
  datos: DatosMotivo,
) {
  await rolPropio(ctx, codigo);
  const [r] = await ctx.db.batch([
    ctx.db
      .prepare(
        `UPDATE roles SET eliminado_en = ?, eliminado_por = ?, motivo_eliminado = ?
         WHERE codigo = ? AND eliminado_en IS NULL
           AND NOT EXISTS (SELECT 1 FROM usuario_roles WHERE rol_codigo = ?)`,
      )
      .bind(ctx.ahora, sesion(ctx).usuario, datos.motivo, codigo, codigo),
    sqlAuditoria(ctx, 'RolEliminado', MODULO, codigo, null, datos, {
      sql: `EXISTS (SELECT 1 FROM roles WHERE codigo = ? AND eliminado_en = ?)`,
      params: [codigo, ctx.ahora],
    }),
  ]);
  if (!r!.meta.changes) {
    const enUso = await ctx.db
      .prepare(`SELECT COUNT(*) AS n FROM usuario_roles WHERE rol_codigo = ?`)
      .bind(codigo)
      .first<{ n: number }>();
    if (enUso?.n) {
      throw new ApiError(
        400,
        `En uso por ${enUso.n} cuenta${enUso.n === 1 ? '' : 's'}`,
      );
    }
    throw conflicto();
  }
  return { codigo };
}
