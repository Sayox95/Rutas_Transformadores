/** Enlaces y secretos de Cloudflare que usa la API. */
export interface Env {
  DB: D1Database;
  /** Llave de openrouteservice (secreto). Sin ella se usa OSRM público. */
  ORS_API_KEY?: string;
  /** Pedidos al motor de ruteo por cuenta y día (sin contar la caché). */
  LIMITE_RUTEO_DIA?: string;
  /** Pedidos al motor de ruteo por cuenta y minuto. */
  LIMITE_RUTEO_MINUTO?: string;
  /** Días que se guarda una respuesta del motor de ruteo. */
  DIAS_CACHE_RUTEO?: string;
}

/** Cuenta de la sesión, como los claims del token del SSO. */
export interface UsuarioSesion {
  id: string;
  usuario: string;
  correo: string;
  nombre: string;
  telefono: string;
  debeCambiarPassword: boolean;
  permisos: string[];
  roles: { codigo: string; nombre: string }[];
}

/** Lo que recibe cada acción: base, hora del servidor y sesión. */
export interface Contexto {
  env: Env;
  db: D1Database;
  req: Request;
  /** Hora del servidor en ISO 8601 UTC. */
  ahora: string;
  usuario: UsuarioSesion | null;
  /** Token de la sesión actual (solo para cerrarla). */
  tokenHash: string | null;
  /** Cabeceras extra para la respuesta (cookies). */
  cabeceras: Headers;
  esperar: (p: Promise<unknown>) => void;
}

/** La sesión de la acción; las rutas con permiso siempre la tienen. */
export function sesion(ctx: Contexto): UsuarioSesion {
  if (!ctx.usuario) throw new Error('Ruta sin sesión');
  return ctx.usuario;
}
