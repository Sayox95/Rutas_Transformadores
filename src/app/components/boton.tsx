import type { ButtonHTMLAttributes } from 'react';
import { tonos } from '@common/tonos';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'primario' | 'secundario' | 'peligro';
  ocupado?: boolean;
}

/** Botón común; en espera muestra un indicador y no se puede volver a pulsar. */
export function Boton({
  variante = 'secundario',
  ocupado = false,
  className = '',
  disabled,
  children,
  type = 'button',
  ...resto
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled || ocupado}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${tonos[variante]} ${className}`}
      {...resto}
    >
      {ocupado && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
      )}
      {children}
    </button>
  );
}
