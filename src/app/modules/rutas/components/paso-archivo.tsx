import { useState } from 'react';
import { tonos } from '@common/tonos';

interface Props {
  cargando: boolean;
  error: string | null;
  alElegir: (f: File) => void;
}

/** Zona para soltar o elegir el archivo. */
export function PasoArchivo({ cargando, error, alElegir }: Props) {
  const [encima, setEncima] = useState(false);
  return (
    <div className="mx-auto max-w-xl space-y-3">
      <label
        onDragOver={e => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={e => {
          e.preventDefault();
          setEncima(false);
          const f = e.dataTransfer.files[0];
          if (f) alElegir(f);
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed bg-white px-6 py-12 text-center transition-colors ${
          encima
            ? 'border-teal-600 bg-teal-50'
            : 'border-slate-300 hover:border-teal-500'
        }`}
      >
        <span className="text-4xl">📄</span>
        <span className="font-medium">
          {cargando ? 'Leyendo…' : 'Suelte o elija un archivo'}
        </span>
        <span className="text-sm text-slate-500">
          CSV o Excel (.xlsx) con coordenadas
        </span>
        <input
          type="file"
          accept=".csv,.txt,.xlsx"
          className="sr-only"
          disabled={cargando}
          onChange={e => {
            const f = e.target.files?.[0];
            if (f) alElegir(f);
            e.target.value = '';
          }}
        />
      </label>
      {error && (
        <p
          className={`animar-aparecer rounded-lg px-3 py-2 text-sm ${tonos.error}`}
        >
          {error}
        </p>
      )}
      <p className="text-center text-xs text-slate-500">
        El archivo se lee en este navegador y no se guarda.
      </p>
    </div>
  );
}
