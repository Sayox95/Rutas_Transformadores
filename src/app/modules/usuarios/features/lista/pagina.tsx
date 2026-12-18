import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { NOMBRES_ESTADO_CUENTA, type EstadoCuenta } from '@shared/constantes';
import { fechaHora } from '@common/formato';
import { tonoEstadoCuenta, tonos } from '@common/tonos';
import { useAvisos } from '@components/avisos';
import { Boton } from '@components/boton';
import { Campo } from '@components/campo';
import { Esqueleto } from '@components/esqueleto';
import { Modal } from '@components/modal';
import { FormularioCuenta } from '../../components/formulario-cuenta';
import { SelectorRoles } from '../../components/selector-roles';
import {
  useAprobarCuenta,
  useCrearCuenta,
  useCuentas,
  useRechazarCuenta,
  useRoles,
} from '../../hooks/useUsuarios';
import type { Cuenta } from '../../models/tipos';
import { URL_ROLES, urlCuenta } from '../../urls';

const ESTADOS: EstadoCuenta[] = [
  'pendiente',
  'activa',
  'inactiva',
  'rechazada',
];

export default function PaginaUsuarios() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const estado = params.get('estado') ?? '';
  const [buscar, setBuscar] = useState(params.get('buscar') ?? '');

  // La búsqueda espera 300 ms y queda en la URL.
  useEffect(() => {
    const t = setTimeout(() => {
      setParams(
        p => {
          if (buscar) p.set('buscar', buscar);
          else p.delete('buscar');
          if ((p.get('buscar') ?? '') !== (params.get('buscar') ?? ''))
            p.delete('page');
          return p;
        },
        { replace: true },
      );
    }, 300);
    return () => clearTimeout(t);
  }, [buscar, setParams, params]);

  const lista = useCuentas({
    page,
    buscar: params.get('buscar') ?? '',
    estado,
  });
  const [nueva, setNueva] = useState(false);
  const [temporal, setTemporal] = useState<{
    usuario: string;
    clave: string;
  } | null>(null);
  const [aprobando, setAprobando] = useState<Cuenta | null>(null);
  const [rechazando, setRechazando] = useState<Cuenta | null>(null);
  const crear = useCrearCuenta();

  const cambiarEstado = (e: string) =>
    setParams(p => {
      const actuales = (p.get('estado') ?? '').split(',').filter(Boolean);
      const nuevos = actuales.includes(e)
        ? actuales.filter(x => x !== e)
        : [...actuales, e];
      if (nuevos.length) p.set('estado', nuevos.join(','));
      else p.delete('estado');
      p.delete('page');
      return p;
    });

  const filas = lista.data?.data ?? [];
  const pendientes = filas.filter(c => c.estado === 'pendiente');
  const resto = filas.filter(c => c.estado !== 'pendiente');
  const estados = estado.split(',').filter(Boolean);

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Usuarios</h1>
        <div className="flex flex-wrap gap-2">
          <Link to={URL_ROLES}>
            <Boton>Roles</Boton>
          </Link>
          <Boton variante="primario" onClick={() => setNueva(true)}>
            Nueva cuenta
          </Boton>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <Campo
          etiqueta="Buscar"
          className="min-w-48 flex-1"
          value={buscar}
          onChange={e => setBuscar(e.target.value)}
          placeholder="Nombre, usuario o correo"
        />
        <div className="flex flex-wrap gap-1">
          {ESTADOS.map(e => (
            <button
              key={e}
              onClick={() => cambiarEstado(e)}
              className={`rounded-full border px-3 py-1 text-xs ${
                estados.includes(e)
                  ? 'border-teal-600 bg-teal-50 text-teal-800'
                  : 'border-slate-300 text-slate-600'
              }`}
            >
              {NOMBRES_ESTADO_CUENTA[e]}
            </button>
          ))}
          {estados.length > 0 && (
            <button
              className="px-2 text-xs text-slate-500 underline"
              onClick={() => setParams(p => (p.delete('estado'), p))}
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {lista.isPending ? (
        <Esqueleto filas={6} />
      ) : (
        <>
          {pendientes.length > 0 && (
            <section className={`rounded-2xl p-3 ${tonos.aviso}`}>
              <h2 className="mb-2 text-sm font-semibold">Solicitudes</h2>
              <ul className="space-y-2">
                {pendientes.map(c => (
                  <li
                    key={c.id}
                    className="flex flex-wrap items-center gap-2 rounded-lg bg-white p-3 text-sm text-slate-800"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{c.nombre}</div>
                      <div className="text-xs text-slate-500">
                        {c.correo} · {fechaHora(c.creadoEn)}
                      </div>
                    </div>
                    <div className="flex w-full gap-2 sm:w-auto">
                      <Boton
                        className="flex-auto"
                        onClick={() => setRechazando(c)}
                      >
                        Rechazar
                      </Boton>
                      <Boton
                        variante="primario"
                        className="flex-auto"
                        onClick={() => setAprobando(c)}
                      >
                        Aprobar
                      </Boton>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {resto.map(c => (
              <li key={c.id}>
                <Link
                  to={urlCuenta(c.id)}
                  className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{c.nombre}</div>
                    <div className="truncate text-xs text-slate-500">
                      {c.usuario} ·{' '}
                      {c.roles.map(r => r.nombre).join(', ') || 'Sin rol'}
                    </div>
                  </div>
                  {c.estado !== 'activa' && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${tonoEstadoCuenta[c.estado]}`}
                    >
                      {NOMBRES_ESTADO_CUENTA[c.estado as EstadoCuenta]}
                    </span>
                  )}
                  <span className="text-slate-400">›</span>
                </Link>
              </li>
            ))}
            {!filas.length && (
              <li className="px-4 py-8 text-center text-sm text-slate-500">
                Sin resultados
              </li>
            )}
          </ul>
          {lista.data && lista.data.pageCount > 1 && (
            <div className="flex items-center justify-center gap-3 text-sm">
              <Boton
                disabled={page <= 1}
                onClick={() =>
                  setParams(p => (p.set('page', String(page - 1)), p))
                }
              >
                Anterior
              </Boton>
              <span>
                {page} de {lista.data.pageCount}
              </span>
              <Boton
                disabled={page >= lista.data.pageCount}
                onClick={() =>
                  setParams(p => (p.set('page', String(page + 1)), p))
                }
              >
                Siguiente
              </Boton>
            </div>
          )}
        </>
      )}

      <Modal
        abierto={nueva}
        titulo="Nueva cuenta"
        alCerrar={() => setNueva(false)}
      >
        <FormularioCuenta
          guardando={crear.isPending}
          alGuardar={d =>
            crear.mutate(d, {
              onSuccess: r => {
                setNueva(false);
                setTemporal({ usuario: r.usuario, clave: r.passwordTemporal });
              },
            })
          }
        />
      </Modal>
      <ContraseñaTemporal datos={temporal} alCerrar={() => setTemporal(null)} />
      <Aprobar cuenta={aprobando} alCerrar={() => setAprobando(null)} />
      <Rechazar cuenta={rechazando} alCerrar={() => setRechazando(null)} />
    </div>
  );
}

/** Muestra una sola vez la contraseña temporal de una cuenta. */
export function ContraseñaTemporal({
  datos,
  alCerrar,
}: {
  datos: { usuario: string; clave: string } | null;
  alCerrar: () => void;
}) {
  return (
    <Modal
      abierto={!!datos}
      titulo="Contraseña temporal"
      alCerrar={alCerrar}
      ancho="sm:max-w-sm"
    >
      <p className="text-sm text-slate-600">
        Entréguela a <b>{datos?.usuario}</b>. No se volverá a mostrar.
      </p>
      <p className="my-4 select-all rounded-lg bg-slate-100 p-3 text-center font-mono text-lg tracking-wider">
        {datos?.clave}
      </p>
      <Boton variante="primario" className="w-full" onClick={alCerrar}>
        Listo
      </Boton>
    </Modal>
  );
}

function Aprobar({
  cuenta,
  alCerrar,
}: {
  cuenta: Cuenta | null;
  alCerrar: () => void;
}) {
  const roles = useRoles();
  const aprobar = useAprobarCuenta();
  const avisar = useAvisos();
  const [valor, setValor] = useState<string[]>(['utcd_rutas_usuario']);
  return (
    <Modal
      abierto={!!cuenta}
      titulo={`Aprobar · ${cuenta?.nombre ?? ''}`}
      alCerrar={alCerrar}
    >
      <div className="space-y-4">
        <SelectorRoles
          roles={roles.data ?? []}
          valor={valor}
          alCambiar={setValor}
        />
        <Boton
          variante="primario"
          className="w-full"
          disabled={!valor.length}
          ocupado={aprobar.isPending}
          onClick={() =>
            cuenta &&
            aprobar.mutate(
              { id: cuenta.id, roles: valor },
              {
                onSuccess: () => {
                  avisar('Cuenta aprobada');
                  alCerrar();
                },
              },
            )
          }
        >
          Aprobar
        </Boton>
      </div>
    </Modal>
  );
}

function Rechazar({
  cuenta,
  alCerrar,
}: {
  cuenta: Cuenta | null;
  alCerrar: () => void;
}) {
  const rechazar = useRechazarCuenta();
  const avisar = useAvisos();
  const [motivo, setMotivo] = useState('');
  return (
    <Modal
      abierto={!!cuenta}
      titulo={`Rechazar · ${cuenta?.nombre ?? ''}`}
      alCerrar={alCerrar}
    >
      <div className="space-y-4">
        <Campo
          etiqueta="Motivo"
          value={motivo}
          onChange={e => setMotivo(e.target.value)}
        />
        <Boton
          variante="peligro"
          className="w-full"
          disabled={!motivo.trim()}
          ocupado={rechazar.isPending}
          onClick={() =>
            cuenta &&
            rechazar.mutate(
              { id: cuenta.id, motivo },
              {
                onSuccess: () => {
                  avisar('Solicitud rechazada');
                  setMotivo('');
                  alCerrar();
                },
              },
            )
          }
        >
          Rechazar
        </Boton>
      </div>
    </Modal>
  );
}
