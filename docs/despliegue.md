# Publicar utcd_rutas en Cloudflare

Guía paso a paso. Casi todo se hace **con clics** en páginas web:

| Dónde                                | Para qué                                                  |
| ------------------------------------ | --------------------------------------------------------- |
| **dash.cloudflare.com** (navegador)  | Base de datos, sitio y llave del ruteo                    |
| **github.com** (navegador)           | Anotar el ID de la base en el repositorio                 |
| **openrouteservice.org** (navegador) | Sacar la llave gratuita del motor de ruteo                |
| **Terminal de su computadora**       | Solo una vez, para crear el primer administrador (paso 5) |

No hace falta usar Git ni la terminal para nada más. Cada vez que se suba un
cambio a `main`, Cloudflare vuelve a publicar solo.

> **Si la app anterior ya estaba publicada desde `main`:** ese sitio viejo
> intentará publicar el código nuevo y fallará, pero Cloudflare deja en línea
> su última versión buena. Esta guía crea un sitio **nuevo** (`utcd-rutas`);
> el viejo se desconecta al final (paso 7).

---

## Paso 1. Crear la base de datos (D1)

Navegador → **dash.cloudflare.com**, con la cuenta de la unidad.

1. Menú izquierdo: **Storage & databases → D1 SQL database**.
2. Botón **Create database**.
3. Nombre: `utcd-rutas` (exacto, con guion). Ubicación: _Automatic_.
4. **Create**.
5. En la página de la base, copie el **Database ID**. Es un texto como
   `a1b2c3d4-5678-90ab-cdef-1234567890ab`.

No cree tablas: el sistema las crea solo.

## Paso 2. Anotar el ID en el repositorio

Navegador → **github.com/sayox95/rutas_transformadores**.

1. Abra el archivo **`wrangler.toml`**.
2. Clic en el **lápiz** (_Edit this file_).
3. Busque esta línea:

   ```toml
   database_id = "00000000-0000-0000-0000-000000000000"
   ```

   y cambie los ceros por el ID del paso 1, **dejando las comillas**.

4. Botón verde **Commit changes…** → deje marcado _Commit directly to the
   `main` branch_ → **Commit changes**.

> El Database ID no es una contraseña: sin acceso a su cuenta de Cloudflare no
> sirve para nada. Si prefiere, se lo puede pasar a Claude para que lo suba.

## Paso 3. Crear el sitio (Pages)

Navegador → **dash.cloudflare.com**.

1. Menú izquierdo: **Workers & Pages** → botón **Create** → pestaña
   **Pages** → **Connect to Git** (o _Import an existing Git repository_).
2. Si es la primera vez, autorice a Cloudflare en GitHub y dele acceso al
   repositorio `rutas_transformadores`.
3. Elija `sayox95/rutas_transformadores` → **Begin setup**.
4. Llene así:

   | Campo                  | Valor           |
   | ---------------------- | --------------- |
   | Project name           | `utcd-rutas`    |
   | Production branch      | `main`          |
   | Framework preset       | `None`          |
   | Build command          | `npm run build` |
   | Build output directory | `dist`          |
   | Root directory         | (vacío)         |

5. **Save and Deploy**. La primera publicación tarda unos 2 o 3 minutos.
6. Al terminar, Cloudflare muestra la dirección del sitio, algo como
   `https://utcd-rutas.pages.dev`.
7. Revise que la base quedó enlazada: **el proyecto → Settings → Bindings**
   debe mostrar `DB` → `utcd-rutas`. Se toma sola de `wrangler.toml`.

Si la publicación falla con un error de la base, vuelva al paso 2: el ID quedó
mal copiado o sin comillas.

## Paso 4. Llave del motor de ruteo (recomendado)

Sin llave, la app usa el OSRM público de FOSSGIS, que es de demostración y
puede fallar o ir lento. Con openrouteservice es gratis y más estable.

**4a. Sacar la llave** — navegador → **openrouteservice.org**:

1. **Sign up**, cree la cuenta y confirme el correo.
2. La cuenta lleva a **account.heigit.org → API Key**. Ahí aparece la
   **Basic Key** (gratis) ya creada, oculta con asteriscos.
3. Cópiela con el ícono de **copiar** que está a su derecha (no con el de
   flechas, que la cambia por otra). **No la pegue en el chat, ni en un
   correo, ni en el repositorio**: péguela solo en Cloudflare (4b).

La cuota gratis es compartida por toda la app (p. ej. 500 matrices al día y
40 por minuto). Si se agota, el sistema pasa solo a OSRM, y la caché evita
repetir consultas.

**4b. Guardarla en Cloudflare** — navegador → **dash.cloudflare.com**:

1. **Workers & Pages → utcd-rutas → Settings → Variables and Secrets**.
2. **Add** → Type: **Secret** → Variable name: `ORS_API_KEY` → Value: pegue
   la llave → **Save**.
3. Para que la tome: **Deployments** → en la publicación más reciente, menú
   `⋯` → **Retry deployment**.
4. Para comprobarlo, con sesión de administrador abra
   `https://utcd-rutas.pages.dev/api/v1/ruteo/diagnostico`. Debe decir
   `"configurada": true` y, en `openrouteservice`, `"ok": true`. Si no, el
   `mensaje` explica qué contestó el motor (nunca muestra la llave).

Opcionales (los valores por defecto sirven): `LIMITE_RUTEO_DIA` (2000),
`LIMITE_RUTEO_MINUTO` (40), `DIAS_CACHE_RUTEO` (7). Se agregan igual que la
llave.

## Paso 5. Crear el primer administrador (terminal, una sola vez)

La primera cuenta no se puede crear desde la página: no hay nadie que la
apruebe. Se crea desde su computadora con un script que le pide la contraseña,
la cifra y la guarda directamente en la base de Cloudflare.

### 5a. Instalar Node (si no lo tiene)

Descargue **Node.js 22 LTS** de **nodejs.org** e instálelo con las opciones
por defecto. Cierre y vuelva a abrir cualquier terminal después de instalar.

### 5b. Descargar el proyecto

**Sin Git (más fácil):** en github.com, **después** del paso 2, botón verde
**Code → Download ZIP**. Descomprima el ZIP, por ejemplo en
`Documentos\rutas_transformadores`.

**Con Git (si ya lo usa):**

```bash
git clone https://github.com/sayox95/rutas_transformadores.git
```

### 5c. Abrir una terminal dentro de la carpeta

- **Windows:** abra la carpeta del proyecto en el Explorador (la que tiene
  `package.json`), haga clic en la barra de dirección, escriba `cmd` y
  presione Enter. Se abre el **Símbolo del sistema** ya ubicado ahí.
- **Mac:** abra **Terminal**, escriba `cd ` (con espacio), arrastre la carpeta
  del proyecto a la ventana y presione Enter.

### 5d. Ejecutar, uno por uno

Escriba o pegue cada comando, presione Enter y espere a que termine antes del
siguiente.

Instalar las dependencias (1 o 2 minutos):

```bash
npm install
```

Conectar la terminal con su cuenta de Cloudflare. Se abre el navegador: entre
con la cuenta de la unidad y pulse **Allow**:

```bash
npx wrangler login
```

Crear el administrador. Cambie `nombre.apellido` y `"Nombre Apellido"` por los
suyos:

```bash
node scripts/crear-admin.mjs --usuario nombre.apellido --nombre "Nombre Apellido" --remoto
```

El script pide la contraseña dos veces (mínimo 10 caracteres). **Mientras la
escribe no se ve nada en pantalla; es normal.** Al final dice
`Listo: nombre.apellido es administrador.`

Sin `--remoto`, la cuenta se crea solo en la base de prueba de su computadora
y no en Cloudflare. Si olvida la contraseña, ejecute el mismo comando otra
vez: la restablece.

## Paso 6. Probar

1. Abra la dirección del paso 3 (p. ej. `https://utcd-rutas.pages.dev`).
2. Ingrese con el usuario y la contraseña del paso 5.
3. Suba un archivo de prueba, asigne columnas y genere rutas. Si el ruteo
   funciona, **no** aparecen avisos de «se estimaron en línea recta».
4. Otras personas piden cuenta desde **Solicitar cuenta**; usted las aprueba
   en **Usuarios**.

## Paso 7. Retirar el sitio anterior

Cuando el nuevo funcione: **Workers & Pages** → el sitio viejo → **Settings**
→ desconéctelo del repositorio o elimínelo. Si tenía un dominio propio, páselo
al nuevo en **utcd-rutas → Custom domains**.

## Antes de usarlo en serio

- La cuenta de Cloudflare debe tener dos o más personas de la unidad, con
  verificación en dos pasos.
- Revise los límites vigentes de D1 y Workers en el plan de la cuenta.
- Si una versión nueva falla: **Deployments** → la anterior → `⋯` →
  **Rollback to this deployment**.
