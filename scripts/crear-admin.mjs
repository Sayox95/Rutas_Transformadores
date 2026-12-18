#!/usr/bin/env node
/**
 * Crea o restablece la cuenta del primer administrador.
 *
 *   node scripts/crear-admin.mjs --usuario nombre.apellido --nombre "Nombre" [--correo x@enee.hn] [--remoto]
 *
 * (También `npm run crear-admin -- ...`, salvo en PowerShell, que se come el `--`.)
 *
 * La contraseña se pide por teclado y nunca se guarda ni se muestra.
 */
import { execFileSync } from 'node:child_process';
import { webcrypto as crypto } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';

const args = process.argv.slice(2);
const valor = n => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const usuario = (valor('usuario') ?? '').trim().toLowerCase();
const nombre = (valor('nombre') ?? '').trim();
const correo = (valor('correo') ?? `${usuario}@enee.hn`).trim().toLowerCase();
const remoto = args.includes('--remoto');

if (!/^[a-z0-9._-]+$/.test(usuario) || !nombre) {
  console.error(
    'Uso: npm run crear-admin -- --usuario nombre.apellido --nombre "Nombre" [--remoto]',
  );
  process.exit(1);
}

/** Pide las contraseñas sin mostrarlas en pantalla (una sola lectura). */
const rl = createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: process.stdin.isTTY ?? false,
});
let pregunta = '';
rl._writeToOutput = s => {
  if (s.includes(pregunta)) process.stdout.write(s);
};
const lineas = rl[Symbol.asyncIterator]();
async function pedirClave(texto) {
  pregunta = texto;
  process.stdout.write(texto);
  const { value = '' } = await lineas.next();
  process.stdout.write('\n');
  return value;
}

const b64 = b =>
  Buffer.from(b)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** Mismo formato que server/plumbing/cripto.ts. */
async function hash(clave) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(clave),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 100000 },
    llave,
    256,
  );
  return `pbkdf2$100000$${b64(sal)}$${b64(bits)}`;
}

const clave = await pedirClave('Contraseña (mínimo 10 caracteres): ');
if (clave.length < 10) {
  console.error('La contraseña debe tener al menos 10 caracteres.');
  process.exit(1);
}
if ((await pedirClave('Repita la contraseña: ')) !== clave) {
  console.error('Las contraseñas no coinciden.');
  process.exit(1);
}
rl.close();

const q = s => `'${String(s).replace(/'/g, "''")}'`;
const ahora = new Date().toISOString();
const id = crypto.randomUUID();
const sql = [
  `INSERT INTO roles (codigo, nombre, descripcion, sistema, creado_en)
     VALUES ('utcd_rutas_administrador', 'Administrador', '', 1, ${q(ahora)})
     ON CONFLICT(codigo) DO NOTHING`,
  `INSERT INTO usuarios (id, usuario, correo, nombre, telefono, hash_password, estado,
     debe_cambiar_password, creado_en, actualizado_en)
     VALUES (${q(id)}, ${q(usuario)}, ${q(correo)}, ${q(nombre)}, '', ${q(await hash(clave))},
       'activa', 0, ${q(ahora)}, ${q(ahora)})
     ON CONFLICT(usuario) DO UPDATE SET hash_password = excluded.hash_password,
       estado = 'activa', debe_cambiar_password = 0, actualizado_en = excluded.actualizado_en`,
  `INSERT OR IGNORE INTO usuario_roles (usuario_id, rol_codigo)
     SELECT id, 'utcd_rutas_administrador' FROM usuarios WHERE usuario = ${q(usuario)}`,
  `UPDATE intentos_login SET fallos = 0, bloqueado_hasta = NULL WHERE clave = ${q(usuario)}`,
].join(';\n');

const destino = remoto ? '--remote' : '--local';
// Se llama a wrangler con el mismo Node: en Windows, Node no ejecuta npx.cmd
// sin una consola intermedia.
const wrangler = join(
  dirname(createRequire(import.meta.url).resolve('wrangler/package.json')),
  'bin',
  'wrangler.js',
);
const correr = (argumentos, env = process.env) =>
  execFileSync(process.execPath, [wrangler, ...argumentos], {
    stdio: ['ignore', 'inherit', 'inherit'],
    env,
  });
// Crea las tablas si la base es nueva (mismas migraciones que aplica la API).
correr(['d1', 'migrations', 'apply', 'utcd-rutas', destino], {
  ...process.env,
  CI: '1',
});
correr(['d1', 'execute', 'utcd-rutas', destino, '--command', sql]);
console.log(`Listo: ${usuario} es administrador.`);
