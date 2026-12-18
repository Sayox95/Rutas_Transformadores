/** Contraseñas con PBKDF2-SHA256 y tokens de sesión. */

const ITERACIONES = 100_000; // máximo que admite Workers

const codificar = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const decodificar = (s: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c =>
    c.charCodeAt(0),
  );

async function derivar(
  password: string,
  sal: Uint8Array<ArrayBuffer>,
  iteraciones: number,
) {
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones },
    llave,
    256,
  );
}

/** Hash de contraseña con sal aleatoria: pbkdf2$iteraciones$sal$hash. */
export async function hashPassword(password: string): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const bits = await derivar(password, sal, ITERACIONES);
  return `pbkdf2$${ITERACIONES}$${codificar(sal)}$${codificar(bits)}`;
}

/** Compara en tiempo constante una contraseña con su hash guardado. */
export async function verificarPassword(
  password: string,
  guardado: string,
): Promise<boolean> {
  const [alg, iter, sal, hash] = guardado.split('$');
  if (alg !== 'pbkdf2' || !iter || !sal || !hash) return false;
  const bits = new Uint8Array(
    await derivar(password, decodificar(sal), Number(iter)),
  );
  const esperado = decodificar(hash);
  if (bits.length !== esperado.length) return false;
  let dif = 0;
  for (let i = 0; i < bits.length; i++) dif |= bits[i]! ^ esperado[i]!;
  return dif === 0;
}

/** Token aleatorio para la cookie de sesión. */
export function tokenAleatorio(): string {
  return codificar(crypto.getRandomValues(new Uint8Array(32)));
}

/** SHA-256 en base64url (lo que se guarda de un token o una huella). */
export async function sha256(texto: string): Promise<string> {
  return codificar(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)),
  );
}

const LETRAS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Contraseña temporal de 12 caracteres sin letras confusas. */
export function passwordTemporal(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(b, x => LETRAS[x % LETRAS.length]).join('');
}
