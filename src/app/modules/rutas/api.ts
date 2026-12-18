import { http } from '@common/http';
import type {
  DatosMatriz,
  DatosRutasGeneradas,
  DatosTrazado,
} from '@shared/esquemas';

export interface RespuestaMatriz {
  duraciones: (number | null)[][];
  distancias: (number | null)[][];
  motor: string;
  cache: boolean;
}

export interface RespuestaTrazado {
  geometria: [number, number][];
  duracion: number;
  distancia: number;
  motor: string;
  cache: boolean;
}

const BASE = '/api/v1';

// Silenciosos: si el motor falla, el cálculo sigue con la estimación.
export const apiRutas = {
  matriz: (d: DatosMatriz) =>
    http<RespuestaMatriz>('POST', `${BASE}/ruteo/matriz`, d, {
      silencioso: true,
    }),
  trazado: (d: DatosTrazado) =>
    http<RespuestaTrazado>('POST', `${BASE}/ruteo/trazado`, d, {
      silencioso: true,
    }),
  registrar: (d: DatosRutasGeneradas) =>
    http<{ id: string }>('POST', `${BASE}/rutas/generadas`, d, {
      silencioso: true,
    }),
};
