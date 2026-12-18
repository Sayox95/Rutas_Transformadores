# Despliegue en Cloudflare

Se configura una vez desde el panel de Cloudflare; después, cada push a `main`
publica solo.

## 1. Base de datos (D1)

1. _Storage & Databases → D1 → Create_.
2. Nombre: `utcd-rutas`.
3. Copie el **Database ID** en `wrangler.toml` (`database_id`) y súbalo al
   repositorio.

Las tablas se crean solas con el primer pedido a la API.

## 2. Sitio (Pages)

1. _Workers & Pages → Create → Pages → Connect to Git_.
2. Repositorio: este. Rama de producción: `main`.
3. Comando de build: `npm run build`. Carpeta de salida: `dist`.
4. En _Settings → Bindings_ verifique que aparezca la base `DB` →
   `utcd-rutas`.

## 3. Motor de ruteo (recomendado)

1. Cree una cuenta gratuita en openrouteservice.org y genere una llave
   (_Dashboard → Tokens_).
2. En Cloudflare: _Pages → el sitio → Settings → Variables and Secrets → Add_,
   tipo **Secret**, nombre `ORS_API_KEY`, valor: la llave.
3. Vuelva a publicar (_Deployments → Retry deployment_).

Sin la llave, la app usa el OSRM público de FOSSGIS, que es un servicio de
demostración sin garantía.

Opcionales (tipo texto): `LIMITE_RUTEO_DIA` (2000 pedidos por cuenta y día),
`LIMITE_RUTEO_MINUTO` (60), `DIAS_CACHE_RUTEO` (7).

## 4. Primer administrador

En una computadora con el repositorio y Node 22:

```bash
npx wrangler login
npm install
npm run crear-admin -- --usuario nombre.apellido --nombre "Nombre Apellido" --remoto
```

La contraseña se pide por teclado y no se guarda en ningún lado.

## 5. Antes de salir

- La cuenta de Cloudflare debe tener dos o más personas de la unidad, con
  verificación en dos pasos.
- Revise los límites vigentes de D1 y Workers en el plan de la cuenta.
- Si una versión falla: _Deployments → la anterior → Rollback_.
