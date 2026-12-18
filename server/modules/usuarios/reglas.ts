import { PermisosUsuarios } from '../../../shared/permisos';
import { ApiError } from '../../plumbing/http';

/** Cambio hipotético para revisar que siempre quede quien administre. */
export interface Cambio {
  /** Roles nuevos de una cuenta. */
  rolesDe?: { usuarioId: string; roles: string[] };
  /** Permisos nuevos de un rol. */
  permisosDe?: { rol: string; permisos: string[] };
  /** Cuenta que deja de estar activa. */
  inactiva?: string;
  /** Rol que se elimina. */
  rolEliminado?: string;
}

/**
 * Cuentas activas que tendrían la gestión de usuarios tras el cambio.
 * Se calcula en memoria: las cuentas de un sistema así son pocas.
 */
export async function gestoresTrasCambio(
  db: D1Database,
  cambio: Cambio,
): Promise<Set<string>> {
  const [cuentas, rolesPermisos] = await db.batch([
    db.prepare(
      `SELECT u.id, ur.rol_codigo FROM usuarios u
       LEFT JOIN usuario_roles ur ON ur.usuario_id = u.id
       WHERE u.estado = 'activa'`,
    ),
    db.prepare(
      `SELECT r.codigo, rp.permiso_codigo FROM roles r
       LEFT JOIN rol_permisos rp ON rp.rol_codigo = r.codigo
       WHERE r.eliminado_en IS NULL`,
    ),
  ]);
  const permisos = new Map<string, Set<string>>();
  for (const f of rolesPermisos!.results as {
    codigo: string;
    permiso_codigo: string | null;
  }[]) {
    if (!permisos.has(f.codigo)) permisos.set(f.codigo, new Set());
    if (f.permiso_codigo) permisos.get(f.codigo)!.add(f.permiso_codigo);
  }
  if (cambio.permisosDe) {
    permisos.set(cambio.permisosDe.rol, new Set(cambio.permisosDe.permisos));
  }
  if (cambio.rolEliminado) permisos.delete(cambio.rolEliminado);

  const roles = new Map<string, string[]>();
  for (const f of cuentas!.results as {
    id: string;
    rol_codigo: string | null;
  }[]) {
    if (!roles.has(f.id)) roles.set(f.id, []);
    if (f.rol_codigo) roles.get(f.id)!.push(f.rol_codigo);
  }
  if (cambio.rolesDe) roles.set(cambio.rolesDe.usuarioId, cambio.rolesDe.roles);
  if (cambio.inactiva) roles.delete(cambio.inactiva);

  const gestores = new Set<string>();
  for (const [id, rs] of roles) {
    if (rs.some(r => permisos.get(r)?.has(PermisosUsuarios.Gestionar))) {
      gestores.add(id);
    }
  }
  return gestores;
}

/** Rechaza el cambio si quien lo hace pierde la gestión o no queda nadie con ella. */
export async function protegerGestion(
  db: D1Database,
  yoId: string,
  cambio: Cambio,
  activaAntes = true,
) {
  const gestores = await gestoresTrasCambio(db, cambio);
  if (activaAntes && !gestores.has(yoId)) {
    throw new ApiError(
      400,
      'No puede quitarse a sí mismo la gestión de usuarios',
    );
  }
  if (gestores.size === 0) {
    throw new ApiError(
      400,
      'Debe quedar al menos una cuenta que gestione usuarios',
    );
  }
}

/** Revisa que los roles existan y no estén eliminados. */
export async function validarRoles(db: D1Database, roles: string[]) {
  const unicos = [...new Set(roles)];
  if (!unicos.length) throw new ApiError(400, 'Elija al menos un rol');
  const r = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM roles WHERE eliminado_en IS NULL AND codigo IN (${unicos
        .map(() => '?')
        .join(',')})`,
    )
    .bind(...unicos)
    .first<{ n: number }>();
  if ((r?.n ?? 0) !== unicos.length)
    throw new ApiError(400, 'Hay roles que no existen');
  return unicos;
}

/** Código estable de un rol propio a partir de su nombre. */
export function codigoDeRol(nombre: string, existentes: Set<string>): string {
  const base =
    'utcd_rutas_' +
    nombre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  let codigo = base === 'utcd_rutas_' ? 'utcd_rutas_rol' : base;
  let n = 2;
  const inicial = codigo;
  while (existentes.has(codigo)) codigo = `${inicial}_${n++}`;
  return codigo;
}
