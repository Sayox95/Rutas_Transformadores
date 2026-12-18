import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ROL_ADMINISTRADOR } from '../shared/permisos';
import { crearServidor } from './ayuda';

type Servidor = Awaited<ReturnType<typeof crearServidor>>;
let s: Servidor;

beforeEach(async () => {
  s = await crearServidor();
});
afterEach(async () => {
  await s.cerrar();
});

describe('siembra', () => {
  it('crea los permisos y los roles del sistema', async () => {
    await s.pedir('GET', '/api/v1/sesion/yo');
    const roles = await s.DB.prepare(
      `SELECT codigo FROM roles WHERE sistema = 1 ORDER BY codigo`,
    ).all<{ codigo: string }>();
    expect(roles.results.map(r => r.codigo)).toEqual([
      'utcd_rutas_administrador',
      'utcd_rutas_usuario',
    ]);
    const permisos = await s.DB.prepare(
      `SELECT permiso_codigo FROM rol_permisos WHERE rol_codigo = ?`,
    )
      .bind(ROL_ADMINISTRADOR)
      .all();
    expect(permisos.results).toHaveLength(2);
  });
});

describe('sesión', () => {
  it('sin sesión responde 401', async () => {
    const r = await s.pedir('GET', '/api/v1/sesion/yo');
    expect(r.status).toBe(401);
    expect(r.datos[0].message).toContain('sesión');
  });

  it('yo devuelve la suma de permisos de los roles', async () => {
    const { cookie } = await s.crearCuenta('ana.lopez', ['utcd_rutas_usuario']);
    const r = await s.pedir('GET', '/api/v1/sesion/yo', undefined, cookie);
    expect(r.status).toBe(200);
    expect(r.datos.permisos).toEqual(['utcd_rutas_rutas_generar']);
    expect(r.cookie).toBeNull();
  });

  it('bloquea tras 5 intentos fallidos', async () => {
    await s.crearCuenta('ana.lopez', ['utcd_rutas_usuario']);
    for (let i = 0; i < 5; i++) {
      const r = await s.pedir('POST', '/api/v1/sesion/login', {
        usuario: 'ana.lopez',
        password: 'mala',
      });
      expect(r.status).toBe(400);
    }
    const r = await s.pedir('POST', '/api/v1/sesion/login', {
      usuario: 'ana.lopez',
      password: 'clave-segura-123',
    });
    expect(r.status).toBe(429);
  });

  it('cerrar sesión invalida la cookie', async () => {
    const { cookie } = await s.crearCuenta('ana.lopez', ['utcd_rutas_usuario']);
    await s.pedir('POST', '/api/v1/sesion/logout', {}, cookie);
    const r = await s.pedir('GET', '/api/v1/sesion/yo', undefined, cookie);
    expect(r.status).toBe(401);
  });

  it('rechaza escrituras desde otro origen', async () => {
    const { manejarPeticion } = await import('../server/app');
    const r = await manejarPeticion(
      new Request('https://rutas.test/api/v1/sesion/login', {
        method: 'POST',
        headers: {
          Origin: 'https://otro.test',
          'Content-Type': 'application/json',
        },
        body: '{}',
      }),
      { DB: s.DB },
    );
    expect(r.status).toBe(403);
  });
});

describe('permisos', () => {
  it('un usuario sin gestión no ve las cuentas', async () => {
    const { cookie } = await s.crearCuenta('ana.lopez', ['utcd_rutas_usuario']);
    const r = await s.pedir('GET', '/api/v1/usuarios', undefined, cookie);
    expect(r.status).toBe(403);
  });

  it('la lista de cuentas tiene la forma paginada y tope de 50', async () => {
    const { cookie } = await s.crearCuenta('admin', [ROL_ADMINISTRADOR]);
    const r = await s.pedir(
      'GET',
      '/api/v1/usuarios?pageSize=500',
      undefined,
      cookie,
    );
    expect(r.status).toBe(200);
    expect(r.datos).toMatchObject({
      currentPage: 1,
      pageSize: 50,
      rowCount: 1,
    });
  });
});

describe('solicitud y gestión de cuentas', () => {
  it('pendiente sin acceso, aprobada con roles, contraseña temporal obligatoria', async () => {
    const admin = await s.crearCuenta('admin', [ROL_ADMINISTRADOR]);
    const sol = await s.pedir('POST', '/api/v1/sesion/solicitar-cuenta', {
      correo: 'Luis.Perez@enee.hn',
      nombre: 'Luis Pérez',
      password: 'otra-clave-segura',
    });
    expect(sol.status).toBe(201);
    expect(sol.datos.usuario).toBe('luis.perez');

    const pendiente = await s.pedir('POST', '/api/v1/sesion/login', {
      usuario: 'luis.perez',
      password: 'otra-clave-segura',
    });
    expect(pendiente.status).toBe(400);

    const lista = await s.pedir(
      'GET',
      '/api/v1/usuarios',
      undefined,
      admin.cookie,
    );
    const luis = lista.datos.data[0];
    expect(luis.estado).toBe('pendiente');

    const ap = await s.pedir(
      'POST',
      `/api/v1/usuarios/${luis.id}/aprobar`,
      { roles: ['utcd_rutas_usuario'] },
      admin.cookie,
    );
    expect(ap.status).toBe(200);
    expect(ap.datos.estado).toBe('activa');

    const otra = await s.pedir(
      'POST',
      `/api/v1/usuarios/${luis.id}/aprobar`,
      { roles: ['utcd_rutas_usuario'] },
      admin.cookie,
    );
    expect(otra.status).toBe(409);

    const rest = await s.pedir(
      'POST',
      `/api/v1/usuarios/${luis.id}/restablecer-password`,
      {},
      admin.cookie,
    );
    const login = await s.pedir('POST', '/api/v1/sesion/login', {
      usuario: 'luis.perez',
      password: rest.datos.passwordTemporal,
    });
    expect(login.status).toBe(200);
    expect(login.datos.debeCambiarPassword).toBe(true);
    const bloqueado = await s.pedir(
      'POST',
      '/api/v1/ruteo/matriz',
      {
        modo: 'a_pie',
        puntos: [
          [15, -87],
          [15.1, -87],
        ],
      },
      login.cookie!,
    );
    expect(bloqueado.status).toBe(403);
  });

  it('nadie se quita a sí mismo la gestión ni se desactiva', async () => {
    const admin = await s.crearCuenta('admin', [ROL_ADMINISTRADOR]);
    const r = await s.pedir(
      'PATCH',
      `/api/v1/usuarios/${admin.id}`,
      { nombre: 'Admin', roles: ['utcd_rutas_usuario'] },
      admin.cookie,
    );
    expect(r.status).toBe(400);
    const d = await s.pedir(
      'POST',
      `/api/v1/usuarios/${admin.id}/desactivar`,
      {},
      admin.cookie,
    );
    expect(d.status).toBe(400);
  });

  it('roles propios: crear, no editar los del sistema, no eliminar en uso', async () => {
    const admin = await s.crearCuenta('admin', [ROL_ADMINISTRADOR]);
    const c = await s.pedir(
      'POST',
      '/api/v1/usuarios/roles',
      { nombre: 'Planificación Norte', permisos: ['utcd_rutas_rutas_generar'] },
      admin.cookie,
    );
    expect(c.datos.codigo).toBe('utcd_rutas_planificacion_norte');

    const sis = await s.pedir(
      'PATCH',
      '/api/v1/usuarios/roles/utcd_rutas_usuario',
      { nombre: 'X', permisos: ['utcd_rutas_rutas_generar'] },
      admin.cookie,
    );
    expect(sis.status).toBe(422);

    const ren = await s.pedir(
      'PATCH',
      `/api/v1/usuarios/roles/${c.datos.codigo}`,
      { nombre: 'Otro nombre', permisos: ['utcd_rutas_rutas_generar'] },
      admin.cookie,
    );
    expect(ren.datos.codigo).toBe('utcd_rutas_planificacion_norte');

    await s.crearCuenta('ana', [c.datos.codigo]);
    const el = await s.pedir(
      'POST',
      `/api/v1/usuarios/roles/${c.datos.codigo}/eliminar`,
      { motivo: 'Ya no se usa' },
      admin.cookie,
    );
    expect(el.status).toBe(400);
    expect(el.datos[0].message).toBe('En uso por 1 cuenta');
    const aud = await s.DB.prepare(
      `SELECT COUNT(*) AS n FROM auditoria WHERE evento = 'RolEliminado'`,
    ).first<{ n: number }>();
    expect(aud!.n).toBe(0);
  });
});
