import type { Contexto, UsuarioSesion } from './contexto';
import { sha256, tokenAleatorio } from './cripto';

export const COOKIE_SESION = 'utcd_rutas_sesion';
const DIAS_SESION = 30;
const DIAS_RENOVAR = 15;

const sumarDias = (iso: string, dias: number) =>
  new Date(Date.parse(iso) + dias * 86_400_000).toISOString();

/**
 * Condición SQL «la cuenta tiene este permiso» (por sus roles no eliminados).
 * Es la única forma de preguntarlo en SQL. Usa la columna `u.id`.
 */
export function sqlTienePermiso(): string {
  return `EXISTS (
    SELECT 1 FROM usuario_roles ur
    JOIN roles r ON r.codigo = ur.rol_codigo AND r.eliminado_en IS NULL
    JOIN rol_permisos rp ON rp.rol_codigo = ur.rol_codigo
    WHERE ur.usuario_id = u.id AND rp.permiso_codigo = ?)`;
}

/** Cuenta activa con sus permisos (suma de sus roles) y nombres de roles. */
export async function cargarUsuarioPorId(
  db: D1Database,
  id: string,
): Promise<UsuarioSesion | null> {
  const [u, roles, permisos] = await db.batch([
    db
      .prepare(
        `SELECT id, usuario, correo, nombre, telefono, debe_cambiar_password
         FROM usuarios WHERE id = ? AND estado = 'activa'`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT r.codigo, r.nombre FROM usuario_roles ur
         JOIN roles r ON r.codigo = ur.rol_codigo AND r.eliminado_en IS NULL
         WHERE ur.usuario_id = ? ORDER BY r.nombre`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT DISTINCT rp.permiso_codigo AS codigo FROM usuario_roles ur
         JOIN roles r ON r.codigo = ur.rol_codigo AND r.eliminado_en IS NULL
         JOIN rol_permisos rp ON rp.rol_codigo = ur.rol_codigo
         WHERE ur.usuario_id = ? ORDER BY rp.permiso_codigo`,
      )
      .bind(id),
  ]);
  const fila = u!.results[0] as
    | {
        id: string;
        usuario: string;
        correo: string;
        nombre: string;
        telefono: string;
        debe_cambiar_password: number;
      }
    | undefined;
  if (!fila) return null;
  return {
    id: fila.id,
    usuario: fila.usuario,
    correo: fila.correo,
    nombre: fila.nombre,
    telefono: fila.telefono,
    debeCambiarPassword: fila.debe_cambiar_password === 1,
    roles: roles!.results as { codigo: string; nombre: string }[],
    permisos: (permisos!.results as { codigo: string }[]).map(p => p.codigo),
  };
}

function leerCookie(req: Request, nombre: string): string | null {
  const c = req.headers.get('Cookie') ?? '';
  for (const parte of c.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nombre) return v.join('=');
  }
  return null;
}

function cookie(valor: string, maxAge: number, segura: boolean) {
  return `${COOKIE_SESION}=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${
    segura ? '; Secure' : ''
  }`;
}

const esSegura = (req: Request) => new URL(req.url).protocol === 'https:';

/** Resuelve la sesión de la cookie; la renueva si le quedan menos de 15 días. */
export async function resolverSesion(ctx: Contexto): Promise<void> {
  const token = leerCookie(ctx.req, COOKIE_SESION);
  if (!token) return;
  const hash = await sha256(token);
  const s = await ctx.db
    .prepare(
      `SELECT usuario_id, expira_en FROM sesiones WHERE token_hash = ? AND expira_en > ?`,
    )
    .bind(hash, ctx.ahora)
    .first<{ usuario_id: string; expira_en: string }>();
  if (!s) return;
  const usuario = await cargarUsuarioPorId(ctx.db, s.usuario_id);
  if (!usuario) return;
  ctx.usuario = usuario;
  ctx.tokenHash = hash;
  if (
    Date.parse(s.expira_en) - Date.parse(ctx.ahora) <
    DIAS_RENOVAR * 86_400_000
  ) {
    const expira = sumarDias(ctx.ahora, DIAS_SESION);
    await ctx.db
      .prepare(`UPDATE sesiones SET expira_en = ? WHERE token_hash = ?`)
      .bind(expira, hash)
      .run();
    ctx.cabeceras.append(
      'Set-Cookie',
      cookie(token, DIAS_SESION * 86_400, esSegura(ctx.req)),
    );
  }
}

/** Sentencia que crea una sesión nueva; deja la cookie en la respuesta. */
export async function crearSesion(
  ctx: Contexto,
  usuarioId: string,
): Promise<D1PreparedStatement> {
  const token = tokenAleatorio();
  const hash = await sha256(token);
  ctx.cabeceras.append(
    'Set-Cookie',
    cookie(token, DIAS_SESION * 86_400, esSegura(ctx.req)),
  );
  return ctx.db
    .prepare(
      `INSERT INTO sesiones (token_hash, usuario_id, creado_en, expira_en) VALUES (?, ?, ?, ?)`,
    )
    .bind(hash, usuarioId, ctx.ahora, sumarDias(ctx.ahora, DIAS_SESION));
}

/** Borra la cookie de la respuesta. */
export function borrarCookie(ctx: Contexto) {
  ctx.cabeceras.append('Set-Cookie', cookie('', 0, esSegura(ctx.req)));
  // Vacía la caché HTTP del navegador para este sitio al cerrar sesión.
  ctx.cabeceras.set('Clear-Site-Data', '"cache"');
}

/** Usuario del SSO a partir del correo institucional. */
export function usuarioDeCorreo(correo: string): string {
  const [local = ''] = correo.trim().toLowerCase().split('@');
  const mas = local.indexOf('+');
  return mas >= 0 ? local.slice(mas + 1) : local;
}
