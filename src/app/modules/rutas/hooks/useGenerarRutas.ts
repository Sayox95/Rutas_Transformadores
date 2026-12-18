import { useCallback, useRef, useState } from 'react';
import {
  generarPlan,
  type ConfigPlan,
  type Plan,
} from '@shared/rutas/planificar';
import type { Punto } from '@shared/rutas/puntos';
import { apiRutas } from '../api';
import { proveedorApi } from '../models/proveedor-api';

/** Genera el plan consultando el motor por la API, con avance visible. */
export function useGenerarRutas() {
  const [avance, setAvance] = useState<{
    porcentaje: number;
    mensaje: string;
  } | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const corriendo = useRef(false);

  const generar = useCallback(async (puntos: Punto[], config: ConfigPlan) => {
    if (corriendo.current) return;
    corriendo.current = true;
    setError(null);
    setAvance({ porcentaje: 0, mensaje: 'Iniciando…' });
    try {
      const proveedor = proveedorApi(mensaje =>
        setAvance(a => ({ porcentaje: a?.porcentaje ?? 0, mensaje })),
      );
      const p = await generarPlan(
        puntos,
        config,
        proveedor,
        (porcentaje, mensaje) => setAvance({ porcentaje, mensaje }),
      );
      if (proveedor.agotado()) {
        p.avisos.unshift(
          'Se alcanzó el límite diario del motor: se estimó en línea recta.',
        );
      }
      setPlan(p);
      // Solo cantidades: el contenido del archivo no sale del navegador.
      void apiRutas
        .registrar({
          puntos: puntos.length,
          grupos: p.grupos.length,
          cuadrillas: p.cuadrillas.length,
          dias: p.dias,
        })
        .catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar');
    } finally {
      corriendo.current = false;
      setAvance(null);
    }
  }, []);

  const limpiar = useCallback(() => {
    setPlan(null);
    setError(null);
  }, []);

  return { generar, avance, plan, error, limpiar };
}
