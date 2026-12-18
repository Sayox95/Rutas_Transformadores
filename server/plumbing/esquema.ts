import { ROLES_SISTEMA, MODULOS } from '../../shared/permisos';
import { sha256 } from './cripto';

/**
 * Migraciones del esquema. Cada una es copia exacta de su archivo en
 * migrations/ (lo comprueba tests/esquema.test.ts) y sabe si ya está aplicada.
 * El servidor aplica al arrancar lo que falte y lo anota en d1_migrations.
 */
interface Migracion {
  nombre: string;
  sql: string;
  yaAplicado: (db: D1Database) => Promise<boolean>;
}

const existeTabla = async (db: D1Database, tabla: string) =>
  (await db
    .prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`)
    .bind(tabla)
    .first()) !== null;

export const MIGRACIONES: Migracion[] = [
  {
    nombre: '0001_acceso.sql',
    sql: "-- Cuentas, sesiones, roles, permisos, auditoria y configuracion\n\nCREATE TABLE usuarios (\n  id TEXT PRIMARY KEY,\n  usuario TEXT NOT NULL UNIQUE COLLATE NOCASE,\n  correo TEXT NOT NULL UNIQUE COLLATE NOCASE,\n  nombre TEXT NOT NULL,\n  telefono TEXT NOT NULL DEFAULT '',\n  hash_password TEXT NOT NULL,\n  estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'activa', 'inactiva', 'rechazada')),\n  debe_cambiar_password INTEGER NOT NULL DEFAULT 0 CHECK (debe_cambiar_password IN (0, 1)),\n  motivo_rechazo TEXT,\n  creado_en TEXT NOT NULL,\n  actualizado_en TEXT NOT NULL,\n  ultimo_ingreso_en TEXT\n);\n\nCREATE TABLE sesiones (\n  token_hash TEXT PRIMARY KEY,\n  usuario_id TEXT NOT NULL REFERENCES usuarios(id),\n  creado_en TEXT NOT NULL,\n  expira_en TEXT NOT NULL\n);\nCREATE INDEX ix_sesiones_usuario ON sesiones(usuario_id);\n\nCREATE TABLE intentos_login (\n  clave TEXT PRIMARY KEY,\n  fallos INTEGER NOT NULL DEFAULT 0,\n  desde TEXT NOT NULL,\n  bloqueado_hasta TEXT\n);\n\nCREATE TABLE permisos (\n  codigo TEXT PRIMARY KEY,\n  modulo TEXT NOT NULL,\n  nombre TEXT NOT NULL\n);\n\nCREATE TABLE roles (\n  codigo TEXT PRIMARY KEY,\n  nombre TEXT NOT NULL,\n  descripcion TEXT NOT NULL DEFAULT '',\n  sistema INTEGER NOT NULL DEFAULT 0 CHECK (sistema IN (0, 1)),\n  creado_en TEXT NOT NULL,\n  eliminado_en TEXT,\n  eliminado_por TEXT,\n  motivo_eliminado TEXT\n);\nCREATE UNIQUE INDEX ux_roles_nombre ON roles(nombre COLLATE NOCASE) WHERE eliminado_en IS NULL;\n\nCREATE TABLE rol_permisos (\n  rol_codigo TEXT NOT NULL REFERENCES roles(codigo) ON DELETE CASCADE,\n  permiso_codigo TEXT NOT NULL REFERENCES permisos(codigo) ON DELETE CASCADE,\n  PRIMARY KEY (rol_codigo, permiso_codigo)\n);\n\nCREATE TABLE usuario_roles (\n  usuario_id TEXT NOT NULL REFERENCES usuarios(id),\n  rol_codigo TEXT NOT NULL REFERENCES roles(codigo),\n  PRIMARY KEY (usuario_id, rol_codigo)\n);\n\nCREATE TABLE auditoria (\n  id TEXT PRIMARY KEY,\n  evento TEXT NOT NULL,\n  modulo TEXT NOT NULL,\n  registro_id TEXT NOT NULL,\n  usuario TEXT NOT NULL,\n  en TEXT NOT NULL,\n  antes TEXT,\n  despues TEXT\n);\nCREATE INDEX ix_auditoria_registro ON auditoria(modulo, registro_id, en);\n\nCREATE TABLE configuracion (\n  clave TEXT PRIMARY KEY,\n  valor TEXT NOT NULL\n);\nINSERT INTO configuracion (clave, valor) VALUES ('zona_horaria', 'America/Tegucigalpa');\n",
    yaAplicado: db => existeTabla(db, 'usuarios'),
  },
  {
    nombre: '0002_ruteo.sql',
    sql: "-- Cache de respuestas del motor de ruteo y uso por cuenta\n\nCREATE TABLE cache_ruteo (\n  clave TEXT PRIMARY KEY,\n  tipo TEXT NOT NULL CHECK (tipo IN ('matriz', 'trazado')),\n  modo TEXT NOT NULL,\n  motor TEXT NOT NULL,\n  respuesta TEXT NOT NULL,\n  creado_en TEXT NOT NULL,\n  expira_en TEXT NOT NULL\n);\nCREATE INDEX ix_cache_ruteo_expira ON cache_ruteo(expira_en);\n\nCREATE TABLE uso_ruteo (\n  usuario_id TEXT NOT NULL REFERENCES usuarios(id),\n  periodo TEXT NOT NULL,\n  pedidos INTEGER NOT NULL DEFAULT 0,\n  PRIMARY KEY (usuario_id, periodo)\n);\n",
    yaAplicado: db => existeTabla(db, 'cache_ruteo'),
  },
];

/** Separa un archivo .sql en sentencias (sin ; dentro de comentarios). */
export function sentencias(sql: string): string[] {
  return sql
    .split('\n')
    .filter(l => !l.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map(s => s.trim())
    .filter(Boolean);
}

/** Huella de la siembra de permisos y perfiles de esta versión. */
async function huellaPermisos(): Promise<string> {
  return sha256(JSON.stringify({ MODULOS, ROLES_SISTEMA }));
}

let listo: Promise<void> | null = null;

/**
 * Deja la base al día antes de atender el primer pedido de este servidor.
 * Camino rápido: una sola consulta que confirma migraciones y huella.
 */
export function asegurarEsquema(db: D1Database, ahora: string): Promise<void> {
  if (!listo) {
    listo = prepararEsquema(db, ahora).catch(e => {
      listo = null;
      throw e;
    });
  }
  return listo;
}

async function prepararEsquema(db: D1Database, ahora: string) {
  const huella = await huellaPermisos();
  try {
    const fila = await db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM d1_migrations) AS n,
                (SELECT valor FROM configuracion WHERE clave = 'huella_permisos') AS huella`,
      )
      .first<{ n: number; huella: string | null }>();
    if (fila && fila.n >= MIGRACIONES.length && fila.huella === huella) return;
  } catch {
    // La base es nueva: sigue el camino completo.
  }
  await aplicarMigraciones(db, ahora);
  await sembrarPermisos(db, ahora, huella);
}

async function aplicarMigraciones(db: D1Database, ahora: string) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS d1_migrations (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         name TEXT UNIQUE,
         applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    )
    .run();
  for (const m of MIGRACIONES) {
    const anotada = await db
      .prepare(`SELECT 1 FROM d1_migrations WHERE name = ?`)
      .bind(m.nombre)
      .first();
    if (anotada) continue;
    const anotar = db
      .prepare(`INSERT INTO d1_migrations (name, applied_at) VALUES (?, ?)`)
      .bind(m.nombre, ahora);
    if (await m.yaAplicado(db)) {
      await anotar.run();
      continue;
    }
    await db.batch([...sentencias(m.sql).map(s => db.prepare(s)), anotar]);
  }
}

/**
 * Siembra permisos y perfiles del sistema desde shared/permisos.ts.
 * Nunca toca los roles propios ni los roles de cada cuenta.
 */
async function sembrarPermisos(db: D1Database, ahora: string, huella: string) {
  const codigos = MODULOS.flatMap(m => m.permisos.map(p => p.codigo));
  const sql: D1PreparedStatement[] = [];
  for (const m of MODULOS) {
    for (const p of m.permisos) {
      sql.push(
        db
          .prepare(
            `INSERT INTO permisos (codigo, modulo, nombre) VALUES (?, ?, ?)
             ON CONFLICT(codigo) DO UPDATE SET modulo = excluded.modulo, nombre = excluded.nombre`,
          )
          .bind(p.codigo, m.codigo, p.nombre),
      );
    }
  }
  sql.push(
    db
      .prepare(
        `DELETE FROM permisos WHERE codigo NOT IN (${codigos.map(() => '?').join(',')})`,
      )
      .bind(...codigos),
  );
  for (const r of ROLES_SISTEMA) {
    sql.push(
      db
        .prepare(
          `INSERT INTO roles (codigo, nombre, descripcion, sistema, creado_en) VALUES (?, ?, ?, 1, ?)
           ON CONFLICT(codigo) DO UPDATE SET nombre = excluded.nombre,
             descripcion = excluded.descripcion, sistema = 1, eliminado_en = NULL`,
        )
        .bind(r.codigo, r.nombre, r.descripcion, ahora),
      db
        .prepare(`DELETE FROM rol_permisos WHERE rol_codigo = ?`)
        .bind(r.codigo),
      ...r.permisos.map(p =>
        db
          .prepare(
            `INSERT INTO rol_permisos (rol_codigo, permiso_codigo) VALUES (?, ?)`,
          )
          .bind(r.codigo, p),
      ),
    );
  }
  sql.push(
    db
      .prepare(
        `INSERT INTO configuracion (clave, valor) VALUES ('huella_permisos', ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      .bind(huella),
  );
  await db.batch(sql);
}

/** Solo para pruebas: olvida que el esquema ya se revisó. */
export function reiniciarEsquema() {
  listo = null;
}
