import { get, http, post } from '@common/http';
import type {
  DatosCambiarPassword,
  DatosLogin,
  DatosSolicitarCuenta,
} from '@shared/esquemas';

export interface UsuarioSesion {
  id: string;
  usuario: string;
  correo: string;
  nombre: string;
  telefono: string;
  debeCambiarPassword: boolean;
  permisos: string[];
  roles: { codigo: string; nombre: string }[];
}

const BASE = '/api/v1/sesion';

export const apiSesion = {
  yo: () => get<UsuarioSesion>(`${BASE}/yo`),
  login: (d: DatosLogin) =>
    http<UsuarioSesion>('POST', `${BASE}/login`, d, { silencioso: true }),
  solicitarCuenta: (d: DatosSolicitarCuenta) =>
    http<{ usuario: string }>('POST', `${BASE}/solicitar-cuenta`, d, {
      silencioso: true,
    }),
  cambiarPassword: (d: DatosCambiarPassword) =>
    http<{ ok: true }>('POST', `${BASE}/cambiar-password`, d, {
      silencioso: true,
    }),
  logout: () => post<{ ok: true }>(`${BASE}/logout`),
};
