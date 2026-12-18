import { getPlatformProxy } from 'wrangler';
import { manejarPeticion } from '../server/app';
import type { Env } from '../server/plumbing/contexto';
import { hashPassword } from '../server/plumbing/cripto';
import { reiniciarEsquema } from '../server/plumbing/esquema';

const ORIGEN = 'https://rutas.test';

/** Servidor de prueba con D1 en memoria y un cliente con cookies. */
export async function crearServidor(env: Partial<Env> = {}) {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath: 'wrangler.toml',
    persist: false,
  });
  const DB = proxy.env.DB;
  // Base vacía en cada prueba.
  const tablas = await DB.prepare(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'`,
  ).all<{ name: string }>();
  await DB.prepare('PRAGMA foreign_keys = OFF').run();
  for (const t of tablas.results)
    await DB.prepare(`DROP TABLE "${t.name}"`).run();
  reiniciarEsquema();
  const entorno: Env = { DB, ...env };
  const pendientes: Promise<unknown>[] = [];

  async function pedir(
    metodo: string,
    camino: string,
    cuerpo?: unknown,
    cookie?: string,
  ) {
    const r = await manejarPeticion(
      new Request(ORIGEN + camino, {
        method: metodo,
        headers: {
          'Content-Type': 'application/json',
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      }),
      entorno,
      p => pendientes.push(p),
    );
    await Promise.all(pendientes.splice(0));
    const texto = await r.text();
    return {
      status: r.status,
      datos: texto ? JSON.parse(texto) : null,
      cookie: r.headers.get('Set-Cookie')?.split(';')[0] ?? null,
    };
  }

  /** Crea una cuenta activa con roles, como lo hace crear-admin. */
  async function crearCuenta(
    usuario: string,
    roles: string[],
    password = 'clave-segura-123',
  ) {
    await pedir('POST', '/api/v1/sesion/login', {
      usuario: 'x',
      password: 'x',
    });
    const id = crypto.randomUUID();
    const ahora = new Date().toISOString();
    await DB.batch([
      DB.prepare(
        `INSERT INTO usuarios (id, usuario, correo, nombre, hash_password, estado, creado_en, actualizado_en)
         VALUES (?, ?, ?, ?, ?, 'activa', ?, ?)`,
      ).bind(
        id,
        usuario,
        `${usuario}@enee.hn`,
        usuario,
        await hashPassword(password),
        ahora,
        ahora,
      ),
      ...roles.map(r =>
        DB.prepare(
          `INSERT INTO usuario_roles (usuario_id, rol_codigo) VALUES (?, ?)`,
        ).bind(id, r),
      ),
    ]);
    const login = await pedir('POST', '/api/v1/sesion/login', {
      usuario,
      password,
    });
    return { id, cookie: login.cookie! };
  }

  return { DB, pedir, crearCuenta, cerrar: () => proxy.dispose() };
}
