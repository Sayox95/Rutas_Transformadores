/** Colores suaves de la app (clases de Tailwind). */
export const tonos = {
  primario: 'bg-teal-700 text-white hover:bg-teal-800',
  secundario:
    'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50',
  peligro: 'bg-white text-red-700 border border-red-300 hover:bg-red-50',
  aviso: 'bg-amber-50 text-amber-800 border border-amber-200',
  error: 'bg-red-50 text-red-800 border border-red-200',
  exito: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  info: 'bg-sky-50 text-sky-800 border border-sky-200',
  apagado: 'bg-slate-100 text-slate-500',
} as const;

export const tonoEstadoCuenta: Record<string, string> = {
  pendiente: 'bg-amber-100 text-amber-800',
  activa: 'bg-emerald-100 text-emerald-800',
  inactiva: 'bg-slate-200 text-slate-600',
  rechazada: 'bg-red-100 text-red-700',
};
