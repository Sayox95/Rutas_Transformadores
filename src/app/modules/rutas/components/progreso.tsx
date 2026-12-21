import { useEffect, useState } from 'react';

interface Props {
  porcentaje: number;
  mensaje: string;
}

const reloj = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Avance de la generación. Para que nunca parezca trabado: la barra lleva un
 * brillo que corre siempre, puntos que laten junto al mensaje y un reloj de
 * tiempo transcurrido (este último se mueve aun con «reducir movimiento»).
 */
export function Progreso({ porcentaje, mensaje }: Props) {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    const inicio = Date.now();
    const id = setInterval(
      () => setSegundos(Math.floor((Date.now() - inicio) / 1000)),
      1000,
    );
    return () => clearInterval(id);
  }, []);

  return (
    <div
      className="animar-aparecer mx-auto max-w-md space-y-3 py-16 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full bg-teal-600 transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${Math.max(porcentaje, 3)}%` }}
        />
        <div className="barra-brillo absolute inset-0" />
      </div>
      <p className="flex items-center justify-center gap-2 text-sm text-slate-700">
        <span className="puntos-espera" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        {mensaje}
      </p>
      <p className="text-xs tabular-nums text-slate-500">
        {porcentaje}% · {reloj(segundos)} transcurrido
        {segundos === 1 ? '' : 's'}
      </p>
      {segundos >= 20 && (
        <p className="animar-aparecer rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
          Sigue trabajando. Con muchos puntos o cuadrillas puede tardar unos
          minutos; no cierre ni recargue la pestaña.
        </p>
      )}
    </div>
  );
}
