import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useSesion } from '@common/sesion/contexto-sesion';
import { apiUsuarios } from '../api';

const CLAVE = 'usuarios';

export const useCuentas = (q: {
  page: number;
  buscar: string;
  estado: string;
}) =>
  useQuery({
    queryKey: [CLAVE, 'lista', q],
    queryFn: () => apiUsuarios.listar(q),
    placeholderData: keepPreviousData,
  });

export const useFichaCuenta = (id: string) =>
  useQuery({
    queryKey: [CLAVE, 'ficha', id],
    queryFn: () => apiUsuarios.ficha(id),
  });

export const useRoles = () =>
  useQuery({ queryKey: [CLAVE, 'roles'], queryFn: apiUsuarios.roles });

/** Mutación que, al terminar, espera los datos nuevos antes de resolver. */
function useAccion<A, R>(fn: (a: A) => Promise<R>) {
  const qc = useQueryClient();
  const { recargar } = useSesion();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: [CLAVE] }),
        recargar(),
      ]);
    },
  });
}

export const useCrearCuenta = () => useAccion(apiUsuarios.crear);
export const useEditarCuenta = () =>
  useAccion(
    (a: { id: string; datos: Parameters<typeof apiUsuarios.editar>[1] }) =>
      apiUsuarios.editar(a.id, a.datos),
  );
export const useAprobarCuenta = () =>
  useAccion((a: { id: string; roles: string[] }) =>
    apiUsuarios.aprobar(a.id, { roles: a.roles }),
  );
export const useRechazarCuenta = () =>
  useAccion((a: { id: string; motivo: string }) =>
    apiUsuarios.rechazar(a.id, { motivo: a.motivo }),
  );
export const useDesactivarCuenta = () => useAccion(apiUsuarios.desactivar);
export const useActivarCuenta = () => useAccion(apiUsuarios.activar);
export const useRestablecerPassword = () => useAccion(apiUsuarios.restablecer);
export const useCerrarSesiones = () => useAccion(apiUsuarios.cerrarSesiones);
export const useGuardarRol = () =>
  useAccion(
    (a: {
      codigo?: string;
      datos: Parameters<typeof apiUsuarios.crearRol>[0];
    }) =>
      a.codigo
        ? apiUsuarios.editarRol(a.codigo, a.datos)
        : apiUsuarios.crearRol(a.datos),
  );
export const useEliminarRol = () =>
  useAccion((a: { codigo: string; motivo: string }) =>
    apiUsuarios.eliminarRol(a.codigo, { motivo: a.motivo }),
  );
