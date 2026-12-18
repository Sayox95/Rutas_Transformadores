import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { NOMBRES_ESTADO_CUENTA, type EstadoCuenta } from '@shared/constantes';
import { fechaHora } from '@common/formato';
import { useSesion } from '@common/sesion/contexto-sesion';
import { tonoEstadoCuenta } from '@common/tonos';
import { useAvisos } from '@components/avisos';
import { Boton } from '@components/boton';
import { useConfirmar } from '@components/confirmar';
import { Esqueleto } from '@components/esqueleto';
import { Modal } from '@components/modal';
import { FormularioCuenta } from '../../components/formulario-cuenta';
import {
  useActivarCuenta,
  useCerrarSesiones,
  useDesactivarCuenta,
  useEditarCuenta,
  useFichaCuenta,
  useRestablecerPassword,
} from '../../hooks/useUsuarios';
import { ContraseñaTemporal } from '../lista/pagina';

const EVENTOS: Record<string, string> = {
  CuentaSolicitada: 'Solicitó la cuenta',
  CuentaCreada: 'Cuenta creada',
  CuentaEditada: 'Cuenta editada',
  CuentaAprobada: 'Cuenta aprobada',
  CuentaRechazada: 'Solicitud rechazada',
  CuentaDesactivada: 'Cuenta desactivada',
  CuentaActivada: 'Cuenta activada',
  PasswordRestablecida: 'Contraseña restablecida',
  PasswordCambiada: 'Cambió su contraseña',
  SesionesCerradas: 'Sesiones cerradas',
};

const rolesDe = (d: Record<string, unknown> | null) =>
  Array.isArray(d?.roles)
    ? (d.roles as string[]).map(r => r.replace('utcd_rutas_', '')).join(', ')
    : null;

export default function PaginaFichaCuenta() {
  const { id = '' } = useParams();
  const navegar = useNavigate();
  const { usuario: yo } = useSesion();
  const ficha = useFichaCuenta(id);
  const editar = useEditarCuenta();
  const desactivar = useDesactivarCuenta();
  const activar = useActivarCuenta();
  const restablecer = useRestablecerPassword();
  const cerrarSesiones = useCerrarSesiones();
  const confirmar = useConfirmar();
  const avisar = useAvisos();
  const [editando, setEditando] = useState(false);
  const [temporal, setTemporal] = useState<{
    usuario: string;
    clave: string;
  } | null>(null);

  if (ficha.isPending) {
    return (
      <div className="mx-auto max-w-3xl p-4 sm:p-6">
        <Esqueleto filas={5} alto="h-20" />
      </div>
    );
  }
  const c = ficha.data;
  if (!c) return null;
  const esYo = c.id === yo?.id;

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
        <h1 className="flex-1 text-lg font-semibold">{c.nombre}</h1>
        <span
          className={`rounded-full px-2 py-0.5 text-xs ${tonoEstadoCuenta[c.estado]}`}
        >
          {NOMBRES_ESTADO_CUENTA[c.estado as EstadoCuenta]}
        </span>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">Datos</h2>
          {c.estado !== 'pendiente' && (
            <Boton onClick={() => setEditando(true)}>Editar</Boton>
          )}
        </div>
        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-slate-500">Usuario</dt>
          <dd>{c.usuario}</dd>
          <dt className="text-slate-500">Correo</dt>
          <dd className="break-all">{c.correo}</dd>
          <dt className="text-slate-500">Celular</dt>
          <dd>{c.telefono || '—'}</dd>
          <dt className="text-slate-500">Roles</dt>
          <dd className="flex flex-wrap gap-1">
            {c.roles.map(r => (
              <span
                key={r.codigo}
                className="rounded-full bg-slate-100 px-2 py-0.5 text-xs"
              >
                {r.nombre}
              </span>
            ))}
          </dd>
          <dt className="text-slate-500">Último ingreso</dt>
          <dd>{fechaHora(c.ultimoIngresoEn)}</dd>
          {c.motivoRechazo && (
            <>
              <dt className="text-slate-500">Motivo</dt>
              <dd>{c.motivoRechazo}</dd>
            </>
          )}
        </dl>
      </section>

      {c.estado !== 'pendiente' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-medium">
              Sesiones abiertas · {c.sesiones.length}
            </h2>
            <Boton
              disabled={!c.sesiones.length}
              ocupado={cerrarSesiones.isPending}
              onClick={async () => {
                if (
                  await confirmar({
                    titulo: 'Cerrar todas las sesiones',
                    aceptar: 'Cerrar',
                  })
                ) {
                  cerrarSesiones.mutate(c.id, {
                    onSuccess: () => avisar('Sesiones cerradas'),
                  });
                }
              }}
            >
              Cerrar sesiones
            </Boton>
          </div>
          <div className="flex flex-wrap gap-2">
            <Boton
              ocupado={restablecer.isPending}
              onClick={async () => {
                if (
                  await confirmar({
                    titulo: 'Restablecer contraseña',
                    texto:
                      'Se dará una contraseña temporal y se cerrarán sus sesiones.',
                    aceptar: 'Restablecer',
                  })
                ) {
                  restablecer.mutate(c.id, {
                    onSuccess: r =>
                      setTemporal({
                        usuario: c.usuario,
                        clave: r.passwordTemporal,
                      }),
                  });
                }
              }}
            >
              Restablecer contraseña
            </Boton>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 font-medium">Historial</h2>
        <ol className="space-y-2 text-sm">
          {c.historial.map((h, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-32 shrink-0 text-xs text-slate-500">
                {fechaHora(h.en)}
              </span>
              <span>
                {EVENTOS[h.evento] ?? h.evento}
                <span className="text-slate-500"> · {h.usuario}</span>
                {rolesDe(h.despues) !== null && (
                  <span className="block text-xs text-slate-500">
                    {rolesDe(h.antes) !== null
                      ? `Roles: ${rolesDe(h.antes)} → `
                      : 'Roles: '}
                    {rolesDe(h.despues)}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {(c.estado === 'activa' || c.estado === 'inactiva') && (
        <div>
          {c.estado === 'activa' ? (
            <Boton
              variante="peligro"
              className="w-full"
              disabled={esYo}
              ocupado={desactivar.isPending}
              onClick={async () => {
                if (
                  await confirmar({
                    titulo: 'Desactivar cuenta',
                    texto: 'Se cerrarán sus sesiones y no podrá ingresar.',
                    aceptar: 'Desactivar',
                    peligro: true,
                  })
                ) {
                  desactivar.mutate(c.id, {
                    onSuccess: () => avisar('Cuenta desactivada'),
                  });
                }
              }}
            >
              Desactivar cuenta
            </Boton>
          ) : (
            <Boton
              className="w-full"
              ocupado={activar.isPending}
              onClick={() =>
                activar.mutate(c.id, {
                  onSuccess: () => avisar('Cuenta activada'),
                })
              }
            >
              Activar cuenta
            </Boton>
          )}
          {esYo && (
            <p className="mt-1 text-center text-xs text-slate-500">
              Es su propia cuenta
            </p>
          )}
        </div>
      )}

      <Modal
        abierto={editando}
        titulo="Editar cuenta"
        alCerrar={() => setEditando(false)}
      >
        <FormularioCuenta
          cuenta={c}
          guardando={editar.isPending}
          alGuardar={d =>
            editar.mutate(
              {
                id: c.id,
                datos: {
                  nombre: d.nombre,
                  telefono: d.telefono,
                  roles: d.roles,
                },
              },
              {
                onSuccess: () => {
                  setEditando(false);
                  avisar('Cuenta actualizada');
                },
              },
            )
          }
        />
      </Modal>
      <ContraseñaTemporal datos={temporal} alCerrar={() => setTemporal(null)} />
    </div>
  );
}
