interface Props {
  etiqueta: string;
  ayuda?: string;
  valor: boolean;
  alCambiar: (v: boolean) => void;
}

/** Sí/No con etiqueta. */
export function Interruptor({ etiqueta, ayuda, valor, alCambiar }: Props) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
      <span>
        <span className="block font-medium text-slate-700">{etiqueta}</span>
        {ayuda && <span className="block text-xs text-slate-500">{ayuda}</span>}
      </span>
      <input
        type="checkbox"
        className="peer sr-only"
        checked={valor}
        onChange={e => alCambiar(e.target.checked)}
      />
      <span className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-teal-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-300" />
    </label>
  );
}
