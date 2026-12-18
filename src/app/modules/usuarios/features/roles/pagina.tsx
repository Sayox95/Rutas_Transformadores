import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { esquemaRol, type DatosRol } from '@shared/esquemas';
import { MODULOS } from '@shared/permisos';
import { useAvisos } from '@components/avisos';
import { Boton } from '@components/boton';
import { Campo } from '@components/campo';
import { Esqueleto } from '@components/esqueleto';
import { Modal } from '@components/modal';
import {
  useEliminarRol,
  useGuardarRol,
  useRoles,
} from '../../hooks/useUsuarios';
import type { Rol } from '../../models/tipos';

export default function PaginaRoles() {
  const roles = useRoles();
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState<Rol | 'nuevo' | null>(null);
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
      <div className="flex items-center gap-2">
        <button
          onClick={() => navegar(-1)}
          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          aria-label="Volver"
        >
          ←
        </button>
        <h1 className="flex-1 text-lg font-semibold">Roles</h1>
        <Boton variante="primario" onClick={() => setAbierto('nuevo')}>
          Nuevo rol
        </Boton>
      </div>
      {roles.isPending ? (
        <Esqueleto filas={3} />
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {roles.data?.map(r => (
            <li key={r.codigo}>
              <button
                onClick={() => setAbierto(r)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {r.nombre}
                    {r.sistema && (
                      <span className="ml-2 text-xs text-slate-500">
                        🔒 Del sistema
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    {r.permisos.length} permiso
                    {r.permisos.length === 1 ? '' : 's'} · {r.cuentas} cuenta
                    {r.cuentas === 1 ? '' : 's'}
                  </div>
                </div>
                <span className="text-slate-400">›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Modal
        abierto={abierto !== null}
        titulo={abierto === 'nuevo' ? 'Nuevo rol' : (abierto?.nombre ?? '')}
        alCerrar={() => setAbierto(null)}
      >
        {abierto && (
          <EditorRol
            key={abierto === 'nuevo' ? 'nuevo' : abierto.codigo}
            rol={abierto === 'nuevo' ? undefined : abierto}
            alTerminar={() => setAbierto(null)}
          />
        )}
      </Modal>
    </div>
  );
}

function EditorRol({ rol, alTerminar }: { rol?: Rol; alTerminar: () => void }) {
  const guardar = useGuardarRol();
  const eliminar = useEliminarRol();
  const avisar = useAvisos();
  const [motivo, setMotivo] = useState('');
  const soloLectura = !!rol?.sistema;
  const { register, handleSubmit, control, formState } = useForm<DatosRol>({
    resolver: zodResolver(esquemaRol),
    defaultValues: {
      nombre: rol?.nombre ?? '',
      descripcion: rol?.descripcion ?? '',
      permisos: rol?.permisos ?? [],
    },
  });
  return (
    <div className="space-y-5">
      {soloLectura && (
        <p className="text-sm text-slate-500">
          🔒 Rol del sistema: no se modifica.
        </p>
      )}
      <form
        className="space-y-4"
        onSubmit={handleSubmit(d =>
          guardar.mutate(
            { codigo: rol?.codigo, datos: d },
            {
              onSuccess: () => {
                avisar(rol ? 'Rol actualizado' : 'Rol creado');
                alTerminar();
              },
            },
          ),
        )}
      >
        <Campo
          etiqueta="Nombre"
          readOnly={soloLectura}
          {...register('nombre')}
          error={formState.errors.nombre?.message}
        />
        <Campo
          etiqueta="Para qué sirve"
          readOnly={soloLectura}
          {...register('descripcion')}
        />
        <Controller
          control={control}
          name="permisos"
          render={({ field }) => (
            <div className="space-y-3">
              {MODULOS.map(m => (
                <fieldset
                  key={m.codigo}
                  className="rounded-lg border border-slate-200 p-3"
                >
                  <legend className="px-1 text-xs font-medium uppercase text-slate-500">
                    {m.nombre}
                  </legend>
                  {m.permisos.map(p => (
                    <label
                      key={p.codigo}
                      className="flex items-center gap-2 py-1 text-sm"
                    >
                      <input
                        type="checkbox"
                        className="accent-teal-700"
                        disabled={soloLectura}
                        checked={field.value.includes(p.codigo)}
                        onChange={e =>
                          field.onChange(
                            e.target.checked
                              ? [...field.value, p.codigo]
                              : field.value.filter(v => v !== p.codigo),
                          )
                        }
                      />
                      {p.nombre}
                    </label>
                  ))}
                </fieldset>
              ))}
              {formState.errors.permisos && (
                <p className="text-xs text-red-600">
                  {formState.errors.permisos.message}
                </p>
              )}
            </div>
          )}
        />
        {!soloLectura && (
          <Boton
            type="submit"
            variante="primario"
            className="w-full"
            ocupado={guardar.isPending}
          >
            Guardar
          </Boton>
        )}
      </form>
      {rol && !rol.sistema && (
        <div className="space-y-2 border-t border-slate-200 pt-4">
          {rol.cuentas === 0 && (
            <Campo
              etiqueta="Motivo"
              value={motivo}
              onChange={e => setMotivo(e.target.value)}
            />
          )}
          <Boton
            variante="peligro"
            className="w-full"
            disabled={rol.cuentas > 0 || !motivo.trim()}
            ocupado={eliminar.isPending}
            onClick={() =>
              eliminar.mutate(
                { codigo: rol.codigo, motivo },
                {
                  onSuccess: () => {
                    avisar('Rol eliminado');
                    alTerminar();
                  },
                },
              )
            }
          >
            Eliminar rol
          </Boton>
          {rol.cuentas > 0 && (
            <p className="text-center text-xs text-slate-500">
              En uso por {rol.cuentas} cuenta{rol.cuentas === 1 ? '' : 's'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
