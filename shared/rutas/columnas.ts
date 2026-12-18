/** Roles que puede tener una columna del archivo. */
export const RolesColumna = {
  Ignorar: 'ignorar',
  Id: 'id',
  Latitud: 'latitud',
  Longitud: 'longitud',
  Coordenadas: 'coordenadas',
  Nombre: 'nombre',
  Grupo: 'grupo',
  Tipo: 'tipo',
  Tiempo: 'tiempo',
  Sumar: 'sumar',
  Mostrar: 'mostrar',
} as const;
export type RolColumna = (typeof RolesColumna)[keyof typeof RolesColumna];

export interface DefinicionRol {
  codigo: RolColumna;
  nombre: string;
  /** Solo una columna puede tenerlo. */
  unico: boolean;
  ayuda: string;
}

export const ROLES_COLUMNA: DefinicionRol[] = [
  { codigo: 'ignorar', nombre: 'Ignorar', unico: false, ayuda: 'No se usa' },
  { codigo: 'id', nombre: 'ID', unico: true, ayuda: 'Identifica cada punto' },
  {
    codigo: 'latitud',
    nombre: 'Latitud',
    unico: true,
    ayuda: 'Grados decimales',
  },
  {
    codigo: 'longitud',
    nombre: 'Longitud',
    unico: true,
    ayuda: 'Grados decimales',
  },
  {
    codigo: 'coordenadas',
    nombre: 'Coordenadas',
    unico: true,
    ayuda: 'Latitud y longitud en una celda',
  },
  {
    codigo: 'nombre',
    nombre: 'Nombre',
    unico: true,
    ayuda: 'Se ve en el mapa',
  },
  {
    codigo: 'grupo',
    nombre: 'Grupo',
    unico: true,
    ayuda: 'Puntos que se visitan juntos a pie',
  },
  {
    codigo: 'tipo',
    nombre: 'Tipo',
    unico: true,
    ayuda: 'Marca el punto principal del grupo',
  },
  {
    codigo: 'tiempo',
    nombre: 'Tiempo de servicio',
    unico: true,
    ayuda: 'Minutos en cada punto',
  },
  {
    codigo: 'sumar',
    nombre: 'Sumar',
    unico: false,
    ayuda: 'Total por ruta y día',
  },
  {
    codigo: 'mostrar',
    nombre: 'Mostrar',
    unico: false,
    ayuda: 'Se lleva al resultado',
  },
];

export const ROL_POR_CODIGO = Object.fromEntries(
  ROLES_COLUMNA.map(r => [r.codigo, r]),
) as Record<RolColumna, DefinicionRol>;

/** Definición de una columna. */
export interface DefinicionColumna {
  rol: RolColumna;
  /** Solo para «Sumar»: minutos de trabajo por cada unidad. */
  minutosPorUnidad?: number;
}

/** Una definición por columna, en el orden del archivo. */
export type Mapeo = DefinicionColumna[];

/** Roles que no pueden convivir con otro (Coordenadas frente a Latitud/Longitud). */
const EXCLUYE: Partial<Record<RolColumna, RolColumna[]>> = {
  coordenadas: ['latitud', 'longitud'],
  latitud: ['coordenadas'],
  longitud: ['coordenadas'],
};

/**
 * Columna que ya tiene un rol único (o uno que lo excluye), o null si está
 * libre. Lo usa la pantalla para deshabilitar la opción en las demás columnas.
 */
export function columnaQueOcupa(
  mapeo: Mapeo,
  rol: RolColumna,
  excepto: number,
): number | null {
  if (!ROL_POR_CODIGO[rol].unico) return null;
  const choca = [rol, ...(EXCLUYE[rol] ?? [])];
  const i = mapeo.findIndex((d, j) => j !== excepto && choca.includes(d.rol));
  return i === -1 ? null : i;
}

/** Asigna un rol a una columna si está libre; si no, devuelve el mapeo igual. */
export function asignarRol(
  mapeo: Mapeo,
  columna: number,
  rol: RolColumna,
): Mapeo {
  if (columnaQueOcupa(mapeo, rol, columna) !== null) return mapeo;
  return mapeo.map((d, i) =>
    i === columna
      ? rol === 'sumar'
        ? { rol, minutosPorUnidad: d.minutosPorUnidad ?? 0 }
        : { rol }
      : d,
  );
}

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const PISTAS: [RolColumna, RegExp][] = [
  ['coordenadas', /^(coordenadas?|coords?|ubicacion|latlon|lat lon|lat lng)$/],
  ['latitud', /^(lat|latitud|latitude|y)$/],
  ['longitud', /^(lon|lng|long|longitud|longitude|x)$/],
  ['nombre', /^(nombre|name|descripcion|cliente)$/],
  ['grupo', /^(grupo|group|ruta|sector|id transformador|transformador)$/],
  ['id', /^(id|codigo|cod|clave|identificador)( .*)?$/],
  ['tipo', /^(tipo|type|clase|categoria)$/],
  ['tiempo', /^(tiempo|duracion|minutos|tiempo servicio)( .*)?$/],
];

/** Propone roles por el nombre de cada columna; lo demás queda en Ignorar. */
export function sugerirRoles(encabezados: string[]): Mapeo {
  let mapeo: Mapeo = encabezados.map(() => ({ rol: 'ignorar' }));
  encabezados.forEach((e, i) => {
    const limpio = sinTildes(e);
    const pista = PISTAS.find(([, re]) => re.test(limpio));
    if (pista) mapeo = asignarRol(mapeo, i, pista[0]);
  });
  return mapeo;
}

/** Errores del mapeo que impiden generar. */
export function validarMapeo(mapeo: Mapeo, valorPrincipal: string): string[] {
  const tiene = (r: RolColumna) => mapeo.some(d => d.rol === r);
  const errores: string[] = [];
  if (!tiene('id')) errores.push('Falta la columna ID');
  if (!tiene('coordenadas') && !(tiene('latitud') && tiene('longitud'))) {
    errores.push('Faltan Latitud y Longitud, o Coordenadas');
  }
  if (tiene('tipo') && !valorPrincipal.trim()) {
    errores.push('Indique qué valor de Tipo marca el punto principal');
  }
  return errores;
}

/** Huella de las columnas, para recordar el mapeo de archivos iguales. */
export function huellaEncabezados(encabezados: string[]): string {
  return encabezados.map(sinTildes).join('|');
}
