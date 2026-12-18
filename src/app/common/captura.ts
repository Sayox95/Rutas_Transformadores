/**
 * Marca si hay un archivo cargado o un cálculo en curso: la app no se
 * actualiza sola ni cierra sesión sin avisar mientras tanto.
 */
let enCurso = false;
const oyentes = new Set<() => void>();

export function marcarCaptura(v: boolean) {
  if (enCurso === v) return;
  enCurso = v;
  oyentes.forEach(o => o());
}

export const capturaEnCurso = () => enCurso;

export function alCambiarCaptura(o: () => void) {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
}
