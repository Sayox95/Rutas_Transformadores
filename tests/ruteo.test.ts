import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fabrica } from '../server/modules/ruteo/features/ruteo';
import { motores, type Motor } from '../server/modules/ruteo/motores';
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
});
