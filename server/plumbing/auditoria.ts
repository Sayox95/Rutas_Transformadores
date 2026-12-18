import type { Contexto } from './contexto';

/** Condición SQL opcional: la fila de auditoría solo se escribe si se cumple. */
export interface Si {
  sql: string;
  params: unknown[];
}

/**
 * Sentencia de auditoría con el nombre del evento de dominio que tendrá en TI.
 * Va siempre dentro del mismo batch que la escritura. Con `si`, solo se
 * anota cuando la escritura condicionada sí cambió algo.
 */
export function sqlAuditoria(
  ctx: Contexto,
  evento: string,
  modulo: string,
  registroId: string,
  antes: unknown = null,
  despues: unknown = null,
  si?: Si,
): D1PreparedStatement {
  return ctx.db
    .prepare(
      `INSERT INTO auditoria (id, evento, modulo, registro_id, usuario, en, antes, despues)
       SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${si ? si.sql : '1'}`,
    )
    .bind(
      crypto.randomUUID(),
      evento,
      modulo,
      registroId,
      ctx.usuario?.usuario ?? 'sistema',
      ctx.ahora,
      antes === null ? null : JSON.stringify(antes),
      despues === null ? null : JSON.stringify(despues),
      ...(si?.params ?? []),
    );
}
