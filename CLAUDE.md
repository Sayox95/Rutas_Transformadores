# utcd_rutas · Generador de rutas

Herramienta de un solo uso (al estilo iLovePDF): se sube un CSV o Excel con
coordenadas, se define qué es cada columna, se generan rutas por cuadrilla con
su cronograma y se descarga el resultado. **Nada del archivo se guarda**: vive
en la pestaña y desaparece al cerrarla. Al servidor solo llegan coordenadas
para el motor de ruteo.

Se construye con los **lineamientos UTCD para la nube** (skill
`lineamientos-utcd-nube`); lo que no cubren, con los del marco de TI.

## Estructura

| Carpeta                     | Qué tiene                                                                                                                          |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `shared/`                   | Permisos (`permisos.ts`, única fuente), esquemas zod, constantes y el cálculo de rutas (`shared/rutas/`, reglas puras con pruebas) |
| `server/`                   | API: `app.ts`, `plumbing/` (enrutador, sesión, migraciones, auditoría) y `modules/<modulo>/`                                       |
| `functions/api/[[ruta]].ts` | Una sola Function para toda la API                                                                                                 |
| `migrations/`               | Migraciones `.sql`; cada una tiene su copia en `server/plumbing/esquema.ts`                                                        |
| `src/app/`                  | Frontend React: `common/`, `components/`, `layout/`, `modules/<modulo>/`                                                           |
| `tests/`                    | vitest: reglas de rutas, acceso y proxy de ruteo con D1 local                                                                      |
| `legado/`                   | La app anterior de rutas de transformadores, como referencia                                                                       |

## Módulos

- `utcd_rutas_rutas`: generar rutas (pantalla principal) y proxy de ruteo
  (`/api/v1/ruteo`). Ver `docs/permisos.md`.
- `utcd_rutas_usuarios`: cuentas, roles y sesión según la receta §22.

## Reglas del negocio

- Roles de columna **únicos** (ID, Latitud, Longitud, Coordenadas, Nombre,
  Grupo, Tipo, Tiempo de servicio) y **repetibles** (Sumar, Mostrar, Ignorar).
  Coordenadas excluye Latitud y Longitud.
- Las columnas **Sumar** solo se totalizan (grupo, ruta, día, total); no limitan
  las rutas. Opcionalmente suman tiempo (minutos por unidad).
- **Grupo** junta puntos que se visitan a pie; el vehículo para en el punto
  principal (valor elegido de **Tipo**, o el más central).
- El reparto entre cuadrillas equilibra horas de trabajo.
- **Bases de salida**: una o varias, cada una con sus cuadrillas. Cada punto va
  a la base con **menos manejo por carretera** (matriz del motor; la línea
  recta cruza montañas). Con cuadrillas fijas se equilibra solo con puntos de
  frontera (otra base a no más de +50 % o +10 min de manejo): pasan si en la
  base que recibe cada cuadrilla queda con menos trabajo. Si una base termina 2
  o más días después que otra, se avisa para mover cuadrillas. En
  **automático** cada base calcula cuántas cuadrillas necesita. Cada cuadrilla
  sale de su base y vuelve a ella.
- **Edición en el mapa** (resultado): se eligen paradas tocándolas o con un
  área dibujada; se pueden quitar o pasar a otra cuadrilla, y se recalculan
  solo las cuadrillas tocadas (orden, cronograma, km, trazado). Los quitados
  se ven en gris al editar, no se descargan y se devuelven pasándolos a una
  cuadrilla. Hay deshacer.
- Coordenadas válidas: Honduras (latitud 12 a 17, longitud −90 a −83).
- En el navegador solo se recuerdan la configuración y el mapeo de columnas
  (nunca datos del archivo).

## Motor de ruteo

openrouteservice (`api.heigit.org/openrouteservice`) si existe el secreto
`ORS_API_KEY`; si no responde, OSRM de FOSSGIS (`routing.openstreetmap.de`).
Si ninguno responde, la app reintenta (5 y 15 s); tras tres consultas
seguidas sin respuesta, el resto queda en línea recta × factor. Las cuadrillas
así se marcan «aproximada» (aviso rojo, botón «Reintentar con el motor» que
rehace solo esas, y «tiempos aproximados» en el Excel). Diagnóstico para
administradores: `GET /api/v1/ruteo/diagnostico`. La
llave nunca sale del servidor. Respuestas en caché en D1 (`cache_ruteo`, 7 días
por defecto) y límite por cuenta (`uso_ruteo`). Variables opcionales:
`LIMITE_RUTEO_DIA` (2000), `LIMITE_RUTEO_MINUTO` (40), `DIAS_CACHE_RUTEO` (7).

## Comandos

```bash
npm install
npm run build
npx wrangler pages dev dist --port 8788
node scripts/crear-admin.mjs --usuario nombre.apellido --nombre "Nombre" [--remoto]
npm run verificar
npm run format
```

## Excepciones acordadas

- Sin canal de tiempo real (Durable Object). Motivo: nada se guarda ni se
  comparte; el único aviso sería el de solicitudes de cuenta, que el
  administrador ve al abrir Usuarios. Alcance: todo el sistema.
  Aprobó: pendiente de confirmar con el dueño del proyecto.
- Sin alcance por sectores. Motivo: el sistema no guarda registros.
- Colores de cuadrillas en el mapa fuera de `tonos.ts`
  (`shared/rutas/colores.ts`): deben distinguirse entre sí.
  Aprobó: pendiente de confirmar con el dueño del proyecto.
