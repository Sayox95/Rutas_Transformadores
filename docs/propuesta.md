# Propuesta · Generador de rutas (utcd_rutas)

Borrador para confirmar antes de programar. Sale del sistema actual de rutas de
transformadores y lo vuelve genérico: cualquier archivo CSV o Excel con
coordenadas, donde el usuario dice qué es cada columna.

Se construye con los lineamientos UTCD para la nube (Cloudflare Pages +
Functions + D1, React 18 + TypeScript + Vite 5 + Tailwind, PWA), para pasar
después al marco de TI copiando, no rehaciendo.

## 1. Qué hace

1. **Importar** un CSV o Excel (`.xlsx`) y mostrar una vista previa.
2. **Mapear columnas:** a cada columna se le da un rol (sección 2). El mapeo se
   guarda como **plantilla** para reutilizarlo con archivos iguales.
3. **Configurar:** base de salida, jornada, almuerzo, días hábiles, modo de
   transporte, tiempos de servicio y número de cuadrillas (o «automático»).
4. **Calcular:** agrupa, reparte entre cuadrillas equilibrando la carga real
   (tiempo), ordena cada ruta y arma el cronograma por días.
5. **Resultados:** mapa, rutas con sus **totales de cada valor sumable**,
   cronograma y exportación a CSV.

## 2. Roles de columna

| Rol | Obligatorio | Uso |
|---|---|---|
| ID del punto | Sí | Identifica cada fila |
| Latitud / Longitud | Sí | Se aceptan dos columnas o una «lat,lon» |
| Grupo | No | Valor que junta puntos visitados juntos a pie (antes: ID_Transformador) |
| Punto principal | No | Columna y valor que marcan dónde para el vehículo (antes: Tipo = Transformador). Sin él, el punto más cercano al centro del grupo |
| Sumable | No (varias) | Cargas, deudas, moras, cantidades… Solo se suman: por grupo, ruta, día y total |
| Tiempo por unidad | No | Una columna sumable × minutos por unidad (antes: clientes × 2,5 min) |
| Mostrar | No (varias) | Se ve en el mapa, el detalle y la exportación |
| Ignorar | — | No se usa |

**Tiempo de servicio de un grupo** = fijo por grupo + fijo por punto ×
puntos + Σ (sumable × minutos por unidad) + caminata dentro del grupo.

Los valores sumables **no limitan** las rutas: solo se informan.

## 3. Cálculo

Se mantiene el modelo de dos niveles del sistema actual:

- **Dentro del grupo (a pie):** matriz de tiempos a pie, vecino más cercano y
  2‑opt.
- **Entre grupos (vehículo):** reparto entre cuadrillas y orden de cada ruta.

Mejoras sobre la versión actual:

- El reparto equilibra **horas de trabajo**, no cantidad de grupos (hoy una
  cuadrilla puede quedar con mucho más trabajo que otra).
- Sin tope de 4 cuadrillas; colores generados.
- Opción «automático»: cuántas cuadrillas hacen falta para terminar en N días.
- El cálculo pesado corre en el navegador (Web Worker) como regla pura en
  `shared/`, probada aparte. El servidor solo da distancias y tiempos.
- Lectura de CSV con comillas y separador `,` o `;`, y validación de
  coordenadas (Honduras: latitud 12 a 17, longitud −90 a −83).

## 4. Motor de ruteo y protección

El navegador **nunca** llama al motor de ruteo ni ve una llave. Todo pasa por
`/api/v1/ruteo`, que:

- exige sesión y el permiso `utcd_rutas_lotes_calcular`;
- valida las coordenadas y limita los puntos por pedido;
- limita pedidos por cuenta por minuto y por día;
- guarda cada respuesta en D1 (`cache_ruteo`) para no repetir consultas;
- si hay llave (secreto en Cloudflare), nunca la devuelve ni la registra.

Motores, detrás de una misma interfaz en el servidor:

| Motor | Costo | Llave | Notas |
|---|---|---|---|
| OSRM público | Gratis | No | Servidor de demostración, sin garantía; prohíbe uso intensivo. **Por defecto**, con la caché |
| openrouteservice | Gratis con registro | Sí (secreto) | Cuota diaria; matrices hasta 3 500 celdas por pedido; tiene a pie y optimización (VROOM). **Recomendado** como motor principal |
| OSRM o Valhalla propio (mapa de Honduras) | Gratis (software) | No | La mejor opción a largo plazo, pero necesita un servidor: se acuerda con TI |
| Línea recta × factor | Gratis | No | Respaldo si el motor no responde |

## 5. Módulos y permisos (borrador de `docs/permisos.md`)

Sistema: `utcd_rutas`.

| Módulo | Permiso | Acción |
|---|---|---|
| `utcd_rutas_lotes` | `utcd_rutas_lotes_consultar` | Ver lotes, rutas y cronogramas |
| | `utcd_rutas_lotes_crear` | Importar un archivo y mapear columnas |
| | `utcd_rutas_lotes_calcular` | Calcular rutas (usa el motor de ruteo) |
| | `utcd_rutas_lotes_exportar` | Exportar a CSV |
| | `utcd_rutas_lotes_eliminar` | Marcar un lote eliminado, con motivo |
| `utcd_rutas_plantillas` | `utcd_rutas_plantillas_gestionar` | Crear y editar plantillas de mapeo |
| `utcd_rutas_bases` | `utcd_rutas_bases_gestionar` | Bases de salida (catálogo) |
| `utcd_rutas_usuarios` | `utcd_rutas_usuarios_gestionar` | Cuentas y roles (receta §22) |

Perfiles del sistema:

| Perfil | Permisos |
|---|---|
| Administrador | Todos |
| Planificador | Lotes (consultar, crear, calcular, exportar), plantillas |
| Consulta | Lotes (consultar, exportar) |

## 6. Datos (D1)

| Tabla | Contenido |
|---|---|
| `lotes` | `id`, `codigo` (L-000001), nombre, archivo, plantilla, mapeo y configuración (JSON), estado, totales, quién y cuándo; eliminado con motivo |
| `lote_puntos` | Una fila por punto: grupo, principal, lat, lon, sumables y columnas a mostrar (JSON) |
| `lote_rutas` | Resultado: cuadrilla, orden, tiempos, totales y cronograma |
| `plantillas` | `id`, `codigo` (P-000001), nombre, roles por nombre de columna |
| `bases` | Catálogo de bases de salida con `codigo` |
| `cache_ruteo` | Llave = huella de modo + coordenadas; respuesta del motor |
| `auditoria` | Eventos: `LoteCreado`, `LoteCalculado`, `LoteExportado`, `LoteEliminado`, `PlantillaCreada`… |

Más las tablas de sesión, usuarios y roles de la receta (§22).

## 7. Preguntas abiertas

1. **Repositorio:** ¿nuevo `utcd_rutas` desde `utcd-plantilla-nube`? La
   plantilla no está entre los repositorios accesibles de esta sesión.
2. **Alcance:** ¿los lotes se dividen por sector o zona (cada quien ve solo los
   suyos), o todos ven todo?
3. **Guardar lotes:** ¿se guardan en la base para verlos y compartirlos
   después, o solo se calcula y exporta?
4. **Perfiles:** ¿sirven Administrador, Planificador y Consulta?
