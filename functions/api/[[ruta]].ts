import { manejarPeticion } from '../../server/app';
import type { Env } from '../../server/plumbing/contexto';

/** Una sola Function para toda la API (monolito modular). */
export const onRequest: PagesFunction<Env> = ctx =>
  manejarPeticion(ctx.request, ctx.env, p => ctx.waitUntil(p));
