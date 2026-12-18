import { get, http, patch, post, type Pagina } from '@common/http';
import type {
  DatosAprobar,
  DatosCuenta,
  DatosEditarCuenta,
  DatosMotivo,
  DatosRol,
} from '@shared/esquemas';
import type { Cuenta, FichaCuenta, Rol } from './models/tipos';

const BASE = '/api/v1/usuarios';

export const apiUsuarios = {
  listar: (q: { page: number; buscar: string; estado: string }) =>
    get<Pagina<Cuenta>>(
      `${BASE}?${new URLSearchParams({ page: String(q.page), pageSize: '25', buscar: q.buscar, estado: q.estado })}`,
    ),
  ficha: (id: string) => get<FichaCuenta>(`${BASE}/${id}`),
  crear: (d: DatosCuenta) =>
    http<{ id: string; usuario: string; passwordTemporal: string }>(
      'POST',
      BASE,
      d,
    ),
  editar: (id: string, d: DatosEditarCuenta) =>
    patch<Cuenta>(`${BASE}/${id}`, d),
  aprobar: (id: string, d: DatosAprobar) =>
    post<Cuenta>(`${BASE}/${id}/aprobar`, d),
  rechazar: (id: string, d: DatosMotivo) =>
    post<Cuenta>(`${BASE}/${id}/rechazar`, d),
  desactivar: (id: string) => post<Cuenta>(`${BASE}/${id}/desactivar`),
  activar: (id: string) => post<Cuenta>(`${BASE}/${id}/activar`),
  restablecer: (id: string) =>
    post<{ passwordTemporal: string }>(`${BASE}/${id}/restablecer-password`),
  cerrarSesiones: (id: string) =>
    post<{ ok: true }>(`${BASE}/${id}/cerrar-sesiones`),
  roles: () => get<Rol[]>(`${BASE}/roles`),
  crearRol: (d: DatosRol) => post<{ codigo: string }>(`${BASE}/roles`, d),
  editarRol: (codigo: string, d: DatosRol) =>
    patch<{ codigo: string }>(`${BASE}/roles/${codigo}`, d),
  eliminarRol: (codigo: string, d: DatosMotivo) =>
    post<{ codigo: string }>(`${BASE}/roles/${codigo}/eliminar`, d),
};
