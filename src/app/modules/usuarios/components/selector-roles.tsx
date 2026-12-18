import { nombrePermiso } from '@shared/permisos';
import type { Rol } from '../models/tipos';

interface Props {
  roles: Rol[];
  valor: string[];
  alCambiar: (v: string[]) => void;
  error?: string;
}

/** Roles como casillas con su descripción y, debajo, lo que podrá hacer. */
export function SelectorRoles({ roles, valor, alCambiar, error }: Props) {
  const permisos = [
    ...new Set(
      roles.filter(r => valor.includes(r.codigo)).flatMap(r => r.permisos),
    ),
  ];
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-slate-700">Roles</legend>
      <div className="space-y-2">
        {roles.map(r => (
          <label
            key={r.codigo}
            className="flex cursor-pointer gap-3 rounded-lg border border-slate-200 p-3 text-sm has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50"
          >
            <input
              type="checkbox"
              className="mt-0.5 accent-teal-700"
              checked={valor.includes(r.codigo)}
              onChange={e =>
                alCambiar(
                  e.target.checked
                    ? [...valor, r.codigo]
                    : valor.filter(v => v !== r.codigo),
                )
              }
            />
            <span>
              <span className="block font-medium">{r.nombre}</span>
              {r.descripcion && (
                <span className="text-slate-500">{r.descripcion}</span>
              )}
            </span>
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      {permisos.length > 0 && (
        <p className="mt-2 text-xs text-slate-500">
          Podrá: {permisos.map(nombrePermiso).join(' · ').toLowerCase()}
        </p>
      )}
    </fieldset>
  );
}
