/** Estados de una cuenta. */
export const EstadosCuenta = {
  Pendiente: 'pendiente',
  Activa: 'activa',
  Inactiva: 'inactiva',
  Rechazada: 'rechazada',
} as const;
export type EstadoCuenta = (typeof EstadosCuenta)[keyof typeof EstadosCuenta];

export const NOMBRES_ESTADO_CUENTA: Record<EstadoCuenta, string> = {
  pendiente: 'Pendiente',
  activa: 'Activa',
  inactiva: 'Inactiva',
  rechazada: 'Rechazada',
};

/** Rango válido de coordenadas (Honduras). */
export const LIMITES_COORDENADAS = {
  latMin: 12,
  latMax: 17,
  lonMin: -90,
  lonMax: -83,
};

/** Modos de desplazamiento para el motor de ruteo. */
export const ModosRuteo = {
  APie: 'a_pie',
  Vehiculo: 'vehiculo',
} as const;
export type ModoRuteo = (typeof ModosRuteo)[keyof typeof ModosRuteo];

/** Topes de un pedido al motor de ruteo (los revisa el servidor). */
export const TOPES_RUTEO = {
  puntosPorPedido: 100,
  celdasPorMatriz: 2500,
  puntosPorTrazado: 50,
};

/** Máximo de cuadrillas: por base y en total con cuadrillas fijas. */
export const MAX_CUADRILLAS = 100;

/** Tamaño de página de las listas: 25 por defecto, 50 como máximo. */
export const PAGINA = { porDefecto: 25, maximo: 50 };

export const ZONA_HORARIA = 'America/Tegucigalpa';
