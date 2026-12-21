import { useCallback, useRef, useState } from 'react';
import {
  generarPlan,
  reorganizarPlan,
  type CambioPlan,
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
  // Para recalcular tras editar en el mapa, y para deshacer.
  const configUsada = useRef<ConfigPlan | null>(null);
  const [anteriores, setAnteriores] = useState<Plan[]>([]);
  const [recalculando, setRecalculando] = useState(false);

  const generar = useCallback(async (puntos: Punto[], config: ConfigPlan) => {
    if (corriendo.current) return;
    corriendo.current = true;
    configUsada.current = config;
    setAnteriores([]);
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
    setAnteriores([]);
    setError(null);
  }, []);

  /** Quita o mueve paradas y recalcula las cuadrillas afectadas. */
  const editar = useCallback(
    async (cambio: CambioPlan) => {
      const config = configUsada.current;
      if (!plan || !config || corriendo.current) return;
      corriendo.current = true;
      setRecalculando(true);
      try {
        const nuevo = await reorganizarPlan(
          plan,
          cambio,
          config,
          proveedorApi(() => {}),
        );
        setAnteriores(a => [...a, plan].slice(-20));
        setPlan(nuevo);
      } finally {
        corriendo.current = false;
        setRecalculando(false);
      }
    },
    [plan],
  );

  const deshacer = useCallback(() => {
    const previo = anteriores[anteriores.length - 1];
    if (!previo || corriendo.current) return;
    setPlan(previo);
    setAnteriores(anteriores.slice(0, -1));
  }, [anteriores]);

  return {
    generar,
    avance,
    plan,
    error,
    limpiar,
    editar,
    deshacer,
    puedeDeshacer: anteriores.length > 0,
    recalculando,
  };
}
