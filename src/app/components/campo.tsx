import {
  forwardRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta: string;
  error?: string;
  ayuda?: ReactNode;
}

/** Campo de texto con etiqueta, ayuda corta y error. */
export const Campo = forwardRef<HTMLInputElement, Props>(function Campo(
  { etiqueta, error, ayuda, className = '', type, ...resto },
  ref,
) {
  const [ver, setVer] = useState(false);
  const esClave = type === 'password';
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block font-medium text-slate-700">{etiqueta}</span>
      <span className="relative block">
        <input
          ref={ref}
          type={esClave && ver ? 'text' : type}
          className={`w-full rounded-lg border bg-white px-3 py-2 outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-100 read-only:bg-slate-100 read-only:text-slate-500 ${
            error ? 'border-red-400' : 'border-slate-300'
          } ${esClave ? 'pr-10' : ''}`}
          {...resto}
        />
        {esClave && (
          <button
            type="button"
            onClick={() => setVer(v => !v)}
            className="absolute inset-y-0 right-0 px-3 text-slate-500"
            aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            {ver ? '🙈' : '👁'}
          </button>
        )}
      </span>
      {error ? (
        <span className="mt-1 block text-xs text-red-600">{error}</span>
      ) : ayuda ? (
        <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>
      ) : null}
    </label>
  );
});
