import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fabrica } from '../server/modules/ruteo/features/ruteo';
import {
  limpiarLlave,
  motores,
  probarOrs,
  probarOsrm,
  type Motor,
} from '../server/modules/ruteo/motores';
import { crearServidor } from './ayuda';

type Servidor = Awaited<ReturnType<typeof crearServidor>>;
let s: Servidor;
let llamadas = 0;

const falso: Motor = {
  nombre: 'falso',
  async matriz(_m, puntos) {
    llamadas++;
    return {
      duraciones: puntos.map(() => puntos.map(() => 60)),
      distancias: puntos.map(() => puntos.map(() => 100)),
    };
  },
  async trazado(_m, puntos) {
    llamadas++;
    return { geometria: puntos, duracion: 60, distancia: 100 };
  },
};

beforeEach(async () => {
  llamadas = 0;
  fabrica.motores = () => [falso];
  s = await crearServidor({ LIMITE_RUTEO_MINUTO: '3' });
});
afterEach(async () => {
  fabrica.motores = motores;
  fabrica.probarOrs = probarOrs;
  fabrica.probarOsrm = probarOsrm;
  await s.cerrar();
});

const pedido = (lat = 15.5) => ({
  modo: 'vehiculo',
  puntos: [
    [lat, -87.9],
    [15.6, -87.8],
  ],
});

describe('ruteo', () => {
  it('exige el permiso de generar', async () => {
    const r = await s.pedir('POST', '/api/v1/ruteo/matriz', pedido());
    expect(r.status).toBe(401);
  });

  it('valida que las coordenadas estén en Honduras', async () => {
    const { cookie } = await s.crearCuenta('ana', ['utcd_rutas_usuario']);
    const r = await s.pedir(
      'POST',
      '/api/v1/ruteo/matriz',
      {
        modo: 'vehiculo',
        puntos: [
          [40, -87],
          [15, -87],
        ],
      },
      cookie,
    );
    expect(r.status).toBe(400);
  });

  it('rechaza cuerpos enormes sin validarlos', async () => {
    const { cookie } = await s.crearCuenta('ana', ['utcd_rutas_usuario']);
    const puntos = Array.from({ length: 20000 }, () => [15.5, -87.9]);
    const r = await s.pedir(
      'POST',
      '/api/v1/ruteo/matriz',
      { modo: 'vehiculo', puntos },
      cookie,
    );
    expect(r.status).toBe(413);
    expect(llamadas).toBe(0);
  });

  it('la segunda consulta igual sale de la caché sin llamar al motor', async () => {
    const { cookie } = await s.crearCuenta('ana', ['utcd_rutas_usuario']);
    const a = await s.pedir('POST', '/api/v1/ruteo/matriz', pedido(), cookie);
    expect(a.status).toBe(200);
    expect(a.datos.cache).toBe(false);
    const b = await s.pedir('POST', '/api/v1/ruteo/matriz', pedido(), cookie);
    expect(b.datos.cache).toBe(true);
    expect(b.datos.duraciones).toEqual(a.datos.duraciones);
    expect(llamadas).toBe(1);
  });

  it('limita los pedidos por minuto', async () => {
    const { cookie } = await s.crearCuenta('ana', ['utcd_rutas_usuario']);
    for (let i = 0; i < 3; i++) {
      const r = await s.pedir(
        'POST',
        '/api/v1/ruteo/trazado',
        pedido(15 + i / 10),
        cookie,
      );
      expect(r.status).toBe(200);
    }
    const r = await s.pedir(
      'POST',
      '/api/v1/ruteo/trazado',
      pedido(15.9),
      cookie,
    );
    expect(r.status).toBe(429);
  });

  it('si ningún motor responde, 502 sin detalles', async () => {
    fabrica.motores = () => [
      {
        ...falso,
        matriz: async () => {
          throw new Error('llave-secreta');
        },
      },
    ];
    const { cookie } = await s.crearCuenta('ana', ['utcd_rutas_usuario']);
    const r = await s.pedir('POST', '/api/v1/ruteo/matriz', pedido(), cookie);
    expect(r.status).toBe(502);
    expect(JSON.stringify(r.datos)).not.toContain('llave');
  });

  it('limpia espacios y saltos de línea de la llave', () => {
    expect(limpiarLlave('  abc123\n')).toBe('abc123');
    expect(limpiarLlave('  \n')).toBeUndefined();
    expect(limpiarLlave(undefined)).toBeUndefined();
    expect(motores(' \n').map(m => m.nombre)).toEqual(['osrm']);
    expect(motores(' llave ').map(m => m.nombre)).toEqual([
      'openrouteservice',
      'osrm',
    ]);
  });
});

describe('diagnóstico del motor', () => {
  const bien = {
    ok: true,
    estado: 200,
    mensaje: 'Respondió bien',
    milisegundos: 5,
  };

  it('solo lo ve el administrador', async () => {
    const { cookie } = await s.crearCuenta('ana', ['utcd_rutas_usuario']);
    const r = await s.pedir(
      'GET',
      '/api/v1/ruteo/diagnostico',
      undefined,
      cookie,
    );
    expect(r.status).toBe(403);
  });

  it('dice si falta la llave, sin probar openrouteservice', async () => {
    let probadaOrs = false;
    fabrica.probarOrs = async () => ((probadaOrs = true), bien);
    fabrica.probarOsrm = async () => bien;
    const { cookie } = await s.crearCuenta('admin', [
      'utcd_rutas_administrador',
    ]);
    const r = await s.pedir(
      'GET',
      '/api/v1/ruteo/diagnostico',
      undefined,
      cookie,
    );
    const d = r.datos as {
      llave: { configurada: boolean };
      openrouteservice: { ok: boolean; mensaje: string };
      limitePorMinuto: number;
    };
    expect(d.llave.configurada).toBe(false);
    expect(d.openrouteservice.ok).toBe(false);
    expect(d.openrouteservice.mensaje).toContain('ORS_API_KEY');
    expect(probadaOrs).toBe(false);
    expect(d.limitePorMinuto).toBe(3);
  });

  it('nunca devuelve la llave', async () => {
    await s.cerrar();
    s = await crearServidor({ ORS_API_KEY: ' llave-secreta-123\n' });
    let usada = '';
    fabrica.probarOrs = async llave => ((usada = llave), bien);
    fabrica.probarOsrm = async () => bien;
    const { cookie } = await s.crearCuenta('admin', [
      'utcd_rutas_administrador',
    ]);
    const r = await s.pedir(
      'GET',
      '/api/v1/ruteo/diagnostico',
      undefined,
      cookie,
    );
    const texto = JSON.stringify(r.datos);
    expect(usada).toBe('llave-secreta-123');
    expect(texto).not.toContain('llave-secreta');
    const d = JSON.parse(texto) as {
      llave: {
        configurada: boolean;
        caracteres: number;
        teniaEspaciosOSaltos: boolean;
      };
    };
    expect(d.llave).toEqual({
      configurada: true,
      caracteres: 17,
      teniaEspaciosOSaltos: true,
    });
  });
});
