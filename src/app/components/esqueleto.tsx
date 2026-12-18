/** Bloques grises con la forma del contenido mientras carga. */
export function Esqueleto({
  filas = 4,
  alto = 'h-12',
}: {
  filas?: number;
  alto?: string;
}) {
  return (
    <div className="space-y-2" aria-busy="true">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className={`esqueleto rounded-lg bg-slate-200 ${alto}`} />
      ))}
    </div>
  );
}
