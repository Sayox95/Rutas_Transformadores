import { useMutation } from '@tanstack/react-query';
import { apiSesion } from '../api';

export const useLogin = () => useMutation({ mutationFn: apiSesion.login });
export const useSolicitarCuenta = () =>
  useMutation({ mutationFn: apiSesion.solicitarCuenta });
export const useCambiarPassword = () =>
  useMutation({ mutationFn: apiSesion.cambiarPassword });
