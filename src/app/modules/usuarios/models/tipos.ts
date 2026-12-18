export interface RolCorto {
  codigo: string;
  nombre: string;
}

export interface Cuenta {
  id: string;
  usuario: string;
  correo: string;
  nombre: string;
  telefono: string;
  estado: string;
  debeCambiarPassword: boolean;
  motivoRechazo: string | null;
  creadoEn: string;
  ultimoIngresoEn: string | null;
  roles: RolCorto[];
}

export interface FichaCuenta extends Cuenta {
  sesiones: { creadoEn: string; expiraEn: string }[];
  historial: {
    evento: string;
    usuario: string;
    en: string;
    antes: Record<string, unknown> | null;
    despues: Record<string, unknown> | null;
  }[];
}

export interface Rol {
  codigo: string;
  nombre: string;
  descripcion: string;
  sistema: boolean;
  cuentasActivas: number;
  cuentas: number;
  permisos: string[];
}
