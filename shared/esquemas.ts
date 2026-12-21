import { z } from 'zod';
import {
  LIMITES_COORDENADAS,
  MAX_CUADRILLAS,
  ModosRuteo,
  TOPES_RUTEO,
} from './constantes';

/** Esquemas de entrada: los usa el servidor para validar y la app en sus formularios. */

const texto = (max: number) => z.string().trim().min(1, 'Requerido').max(max);

export const esquemaLogin = z.object({
  usuario: texto(120),
  password: z.string().min(1, 'Requerido').max(200),
});
export type DatosLogin = z.infer<typeof esquemaLogin>;

const password = z
  .string()
  .min(10, 'Mínimo 10 caracteres')
  .max(200, 'Máximo 200 caracteres');

export const esquemaCorreo = z
  .string()
  .trim()
  .toLowerCase()
  .email('Correo no válido')
  .max(160);

export const esquemaSolicitarCuenta = z.object({
  correo: esquemaCorreo,
  nombre: texto(120),
  telefono: z.string().trim().max(30).optional().default(''),
  password,
});
export type DatosSolicitarCuenta = z.infer<typeof esquemaSolicitarCuenta>;

export const esquemaCambiarPassword = z
  .object({
    actual: z.string().min(1, 'Requerido').max(200),
    nueva: password,
    confirmar: z.string(),
  })
  .refine(d => d.nueva === d.confirmar, {
    message: 'No coincide',
    path: ['confirmar'],
  })
  .refine(d => d.nueva !== d.actual, {
    message: 'Debe ser distinta de la actual',
    path: ['nueva'],
  });
export type DatosCambiarPassword = z.infer<typeof esquemaCambiarPassword>;

const listaRoles = z.array(z.string().max(80)).max(50);

export const esquemaCuenta = z.object({
  correo: esquemaCorreo,
  nombre: texto(120),
  telefono: z.string().trim().max(30).optional().default(''),
  roles: listaRoles.min(1, 'Elija al menos un rol'),
});
export type DatosCuenta = z.infer<typeof esquemaCuenta>;

export const esquemaEditarCuenta = esquemaCuenta.omit({ correo: true });
export type DatosEditarCuenta = z.infer<typeof esquemaEditarCuenta>;

export const esquemaAprobar = z.object({
  roles: listaRoles.min(1, 'Elija al menos un rol'),
});
export type DatosAprobar = z.infer<typeof esquemaAprobar>;

export const esquemaMotivo = z.object({
  motivo: texto(300),
});
export type DatosMotivo = z.infer<typeof esquemaMotivo>;

export const esquemaRol = z.object({
  nombre: texto(60),
  descripcion: z.string().trim().max(200).optional().default(''),
  permisos: z.array(z.string().max(80)).min(1, 'Elija al menos un permiso'),
});
export type DatosRol = z.infer<typeof esquemaRol>;

export const esquemaListaUsuarios = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).default(25),
  buscar: z.string().trim().max(80).optional().default(''),
  estado: z.string().trim().max(80).optional().default(''),
});

const coordenada = z.tuple([
  z
    .number()
    .min(LIMITES_COORDENADAS.latMin, 'Latitud fuera de rango')
    .max(LIMITES_COORDENADAS.latMax, 'Latitud fuera de rango'),
  z
    .number()
    .min(LIMITES_COORDENADAS.lonMin, 'Longitud fuera de rango')
    .max(LIMITES_COORDENADAS.lonMax, 'Longitud fuera de rango'),
]);

const modo = z.enum([ModosRuteo.APie, ModosRuteo.Vehiculo]);

const indices = z
  .array(z.number().int().min(0))
  .max(TOPES_RUTEO.puntosPorPedido);

/** Matriz de tiempos y distancias. Coordenadas como [lat, lon]. */
export const esquemaMatriz = z
  .object({
    modo,
    puntos: z.array(coordenada).min(2).max(TOPES_RUTEO.puntosPorPedido),
    origenes: indices.optional(),
    destinos: indices.optional(),
  })
  .superRefine((d, ctx) => {
    const n = d.puntos.length;
    const o = d.origenes ?? [];
    const de = d.destinos ?? [];
    if ([...o, ...de].some(i => i >= n)) {
      ctx.addIssue({ code: 'custom', message: 'Índice fuera de rango' });
    }
    const celdas = (o.length || n) * (de.length || n);
    if (celdas > TOPES_RUTEO.celdasPorMatriz) {
      ctx.addIssue({ code: 'custom', message: 'Matriz demasiado grande' });
    }
  });
export type DatosMatriz = z.infer<typeof esquemaMatriz>;

/** Trazado por calles de una secuencia de puntos [lat, lon]. */
export const esquemaTrazado = z.object({
  modo,
  puntos: z.array(coordenada).min(2).max(TOPES_RUTEO.puntosPorTrazado),
});
export type DatosTrazado = z.infer<typeof esquemaTrazado>;

/** Registro de uso: solo cantidades, nunca datos del archivo. */
export const esquemaRutasGeneradas = z.object({
  puntos: z.number().int().min(0).max(1_000_000),
  grupos: z.number().int().min(0).max(1_000_000),
  cuadrillas: z.number().int().min(0).max(1000),
  dias: z.number().int().min(0).max(10_000),
});
export type DatosRutasGeneradas = z.infer<typeof esquemaRutasGeneradas>;

const hora = z.string().regex(/^\d{2}:\d{2}$/, 'Hora no válida');

/** Configuración de un cálculo de rutas (solo vive en el navegador). */
export const esquemaBase = z.object({
  nombre: z.string().trim().min(1, 'Requerido').max(60, 'Máximo 60 caracteres'),
  lat: z.coerce
    .number({ invalid_type_error: 'Requerido' })
    .min(LIMITES_COORDENADAS.latMin, 'Fuera de Honduras')
    .max(LIMITES_COORDENADAS.latMax, 'Fuera de Honduras'),
  lon: z.coerce
    .number({ invalid_type_error: 'Requerido' })
    .min(LIMITES_COORDENADAS.lonMin, 'Fuera de Honduras')
    .max(LIMITES_COORDENADAS.lonMax, 'Fuera de Honduras'),
  cuadrillas: z.coerce
    .number({ invalid_type_error: 'Requerido' })
    .int('Número entero')
    .min(0, 'Mínimo 0')
    .max(MAX_CUADRILLAS, `Máximo ${MAX_CUADRILLAS}`),
});

/** Configuración de un cálculo de rutas (solo vive en el navegador). */
export const esquemaConfigRutas = z
  .object({
    bases: z
      .array(esquemaBase)
      .min(1, 'Agregue al menos una base')
      .max(20, 'Máximo 20 bases'),
    automatico: z.boolean(),
    diasObjetivo: z.coerce
      .number()
      .int()
      .min(1, 'Mínimo 1')
      .max(60, 'Máximo 60'),
    fechaInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida'),
    inicio: hora,
    fin: hora,
    almuerzoActivo: z.boolean(),
    almuerzoInicio: hora,
    almuerzoMinutos: z.coerce.number().int().min(0).max(180),
    sinFinDeSemana: z.boolean(),
    minutosPorGrupo: z.coerce.number().min(0).max(600),
    minutosPorPunto: z.coerce.number().min(0).max(600),
    factorTrafico: z.coerce.number().min(1, 'Mínimo 1').max(4, 'Máximo 4'),
    caminataConMotor: z.boolean(),
    trazados: z.boolean(),
  })
  .refine(d => d.fin > d.inicio, {
    message: 'Debe ser después del inicio',
    path: ['fin'],
  })
  .refine(d => d.automatico || d.bases.some(b => b.cuadrillas > 0), {
    message: 'Al menos una base debe tener cuadrillas',
    path: ['bases'],
  })
  .refine(
    d =>
      d.automatico ||
      d.bases.reduce((s, b) => s + b.cuadrillas, 0) <= MAX_CUADRILLAS,
    {
      message: `Máximo ${MAX_CUADRILLAS} cuadrillas en total`,
      path: ['bases'],
    },
  );
export type DatosConfigRutas = z.infer<typeof esquemaConfigRutas>;
