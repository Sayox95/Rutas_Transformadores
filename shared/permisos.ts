/**
 * Única fuente de módulos, permisos y perfiles del sistema.
 * Al arrancar, el servidor siembra estas listas en la base. Al migrar al marco
 * de TI, el seeder del SSO se escribe copiando estos códigos.
 */
export const SISTEMA = 'utcd_rutas';

export const PREFIJO_ROL = `${SISTEMA}_`;
export const PATRON_ROL = /^utcd_rutas_[a-z0-9_]+$/;

export const PermisosRutas = {
  Generar: 'utcd_rutas_rutas_generar',
} as const;

export const PermisosUsuarios = {
  Gestionar: 'utcd_rutas_usuarios_gestionar',
} as const;

export interface DefinicionModulo {
  codigo: string;
  nombre: string;
  permisos: { codigo: string; nombre: string }[];
}

/** Módulos con sus permisos legibles (lo que registrará el seeder del SSO). */
export const MODULOS: DefinicionModulo[] = [
  {
    codigo: 'utcd_rutas_rutas',
    nombre: 'Rutas',
    permisos: [
      {
        codigo: PermisosRutas.Generar,
        nombre: 'Generar rutas desde un archivo',
      },
    ],
  },
  {
    codigo: 'utcd_rutas_usuarios',
    nombre: 'Usuarios',
    permisos: [
      {
        codigo: PermisosUsuarios.Gestionar,
        nombre: 'Gestionar cuentas y roles',
      },
    ],
  },
];

export const TODOS_LOS_PERMISOS = MODULOS.flatMap(m =>
  m.permisos.map(p => p.codigo),
);

export interface DefinicionRol {
  codigo: string;
  nombre: string;
  descripcion: string;
  permisos: string[];
}

/** Perfiles del sistema: se siembran al arrancar y no se editan desde la app. */
export const ROLES_SISTEMA: DefinicionRol[] = [
  {
    codigo: 'utcd_rutas_administrador',
    nombre: 'Administrador',
    descripcion: 'Gestiona cuentas y roles, y genera rutas',
    permisos: TODOS_LOS_PERMISOS,
  },
  {
    codigo: 'utcd_rutas_usuario',
    nombre: 'Usuario',
    descripcion: 'Genera rutas desde un archivo',
    permisos: [PermisosRutas.Generar],
  },
];

export const ROL_ADMINISTRADOR = 'utcd_rutas_administrador';

/** Nombre legible de un permiso, para mostrar «Podrá: …». */
export function nombrePermiso(codigo: string): string {
  for (const m of MODULOS) {
    const p = m.permisos.find(x => x.codigo === codigo);
    if (p) return p.nombre;
  }
  return codigo;
}
