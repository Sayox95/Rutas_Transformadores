import type { DatosMatriz, DatosTrazado } from '../../../../shared/esquemas';
import { sesion, type Contexto } from '../../../plumbing/contexto';
import { sha256 } from '../../../plumbing/cripto';
import { ApiError } from '../../../plumbing/http';
import {
  conRespaldo,
  limpiarLlave,
  motores,
  probarOrs,
  probarOsrm,
  type Motor,
  type ResultadoMatriz,
  type ResultadoTrazado,
} from '../motores';

const numero = (v: string | undefined, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : def;
};

/** Huella de un pedido: misma consulta, misma llave, sin importar quién la hizo. */
async function llave(tipo: string, datos: unknown) {
  return `${tipo}:${await sha256(JSON.stringify(datos))}`;
}

async function deCache<T>(ctx: Contexto, clave: string) {
  const f = await ctx.db
    .prepare(
      `SELECT respuesta, motor FROM cache_ruteo WHERE clave = ? AND expira_en > ?`,
    )
    .bind(clave, ctx.ahora)
    .first<{ respuesta: string; motor: string }>();
  return f ? { motor: f.motor, resultado: JSON.parse(f.respuesta) as T } : null;
}

function guardarCache(
  ctx: Contexto,
  clave: string,
  tipo: 'matriz' | 'trazado',
  modo: string,
  motor: string,
  respuesta: unknown,
) {
  const dias = numero(ctx.env.DIAS_CACHE_RUTEO, 7);
  const expira = new Date(
    Date.parse(ctx.ahora) + dias * 86_400_000,
  ).toISOString();
  // Después de responder: guarda y limpia lo vencido.
  ctx.esperar(
    ctx.db.batch([
      ctx.db
        .prepare(
          `INSERT INTO cache_ruteo (clave, tipo, modo, motor, respuesta, creado_en, expira_en)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(clave) DO UPDATE SET respuesta = excluded.respuesta,
             motor = excluded.motor, creado_en = excluded.creado_en, expira_en = excluded.expira_en`,
        )
        .bind(
          clave,
          tipo,
          modo,
          motor,
          JSON.stringify(respuesta),
          ctx.ahora,
          expira,
        ),
      ctx.db
        .prepare(`DELETE FROM cache_ruteo WHERE expira_en <= ?`)
        .bind(ctx.ahora),
    ]),
  );
}

/**
 * Cuenta un pedido al motor para la cuenta y rechaza si pasa el límite por
 * minuto o por día. Lo que sale de la caché no cuenta.
 */
async function contarPedido(ctx: Contexto) {
  const yo = sesion(ctx);
  const porDia = numero(ctx.env.LIMITE_RUTEO_DIA, 2000);
  // 40: lo que openrouteservice acepta por minuto en su plan gratuito.
  const porMinuto = numero(ctx.env.LIMITE_RUTEO_MINUTO, 40);
  const dia = `d:${ctx.ahora.slice(0, 10)}`;
  const minuto = `m:${ctx.ahora.slice(0, 16)}`;
  const sumar = (periodo: string) =>
    ctx.db
      .prepare(
        `INSERT INTO uso_ruteo (usuario_id, periodo, pedidos) VALUES (?, ?, 1)
         ON CONFLICT(usuario_id, periodo) DO UPDATE SET pedidos = pedidos + 1
         RETURNING pedidos`,
      )
      .bind(yo.id, periodo);
  const [d, m] = await ctx.db.batch<{ pedidos: number }>([
    sumar(dia),
    sumar(minuto),
    ctx.db
      .prepare(
        `DELETE FROM uso_ruteo WHERE usuario_id = ? AND periodo LIKE 'm:%' AND periodo < ?`,
      )
      .bind(yo.id, minuto),
  ]);
  if ((m!.results[0]?.pedidos ?? 0) > porMinuto) {
    throw new ApiError(429, 'Demasiados pedidos seguidos. Espere un minuto.');
  }
  if ((d!.results[0]?.pedidos ?? 0) > porDia) {
    throw new ApiError(429, 'Se alcanzó el límite diario del motor de ruteo.');
  }
}

/** Para pruebas: permite cambiar los motores. */
export const fabrica = { motores, probarOrs, probarOsrm };

/** Matriz de tiempos (s) y distancias (m), desde la caché o el motor. */
export async function matriz(ctx: Contexto, datos: DatosMatriz) {
  const clave = await llave('matriz', datos);
  const guardado = await deCache<ResultadoMatriz>(ctx, clave);
  if (guardado)
    return { ...guardado.resultado, motor: guardado.motor, cache: true };
  await contarPedido(ctx);
  const { motor, resultado } = await conRespaldo(
    fabrica.motores(ctx.env.ORS_API_KEY),
    (m: Motor) =>
      m.matriz(datos.modo, datos.puntos, datos.origenes, datos.destinos),
  );
  guardarCache(ctx, clave, 'matriz', datos.modo, motor, resultado);
  return { ...resultado, motor, cache: false };
}

/** Trazado por calles de una secuencia, desde la caché o el motor. */
export async function trazado(ctx: Contexto, datos: DatosTrazado) {
  const clave = await llave('trazado', datos);
  const guardado = await deCache<ResultadoTrazado>(ctx, clave);
  if (guardado)
    return { ...guardado.resultado, motor: guardado.motor, cache: true };
  await contarPedido(ctx);
  const { motor, resultado } = await conRespaldo(
    fabrica.motores(ctx.env.ORS_API_KEY),
    (m: Motor) => m.trazado(datos.modo, datos.puntos),
  );
  guardarCache(ctx, clave, 'trazado', datos.modo, motor, resultado);
  return { ...resultado, motor, cache: false };
}

/**
 * Diagnóstico para el administrador: si el servidor tiene la llave de
 * openrouteservice y qué contesta cada motor ahora. Nunca devuelve la llave.
 * Gasta una consulta de cada motor y no pasa por la caché.
 */
export async function diagnostico(ctx: Contexto) {
  const cruda = ctx.env.ORS_API_KEY;
  const llave = limpiarLlave(cruda);
  const [ors, osrm] = await Promise.all([
    llave ? fabrica.probarOrs(llave) : Promise.resolve(null),
    fabrica.probarOsrm(),
  ]);
  return {
    llave: {
      configurada: !!llave,
      caracteres: llave?.length ?? 0,
      teniaEspaciosOSaltos: !!cruda && cruda !== cruda.trim(),
    },
    openrouteservice: ors ?? {
      ok: false,
      estado: null,
      mensaje:
        'El servidor no tiene ORS_API_KEY: revise el secreto en Cloudflare y vuelva a publicar.',
      milisegundos: 0,
    },
    osrm,
    limitePorMinuto: numero(ctx.env.LIMITE_RUTEO_MINUTO, 40),
    limitePorDia: numero(ctx.env.LIMITE_RUTEO_DIA, 2000),
  };
}
