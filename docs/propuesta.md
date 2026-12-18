# Propuesta · Generador de rutas (utcd_rutas)

Borrador para confirmar antes de programar. Sale del sistema actual de rutas de
transformadores y lo vuelve genérico: cualquier archivo CSV o Excel con
coordenadas, donde el usuario dice qué es cada columna.

Funciona como una herramienta de un solo uso (al estilo iLovePDF): se sube el
archivo, se generan las rutas, se descarga el resultado y listo. **Nada de lo
que se carga o se calcula se guarda**: vive en la pestaña y desaparece al
cerrarla.

Se construye con los lineamientos UTCD para la nube (Cloudflare Pages +
Functions + D1, React 18 + TypeScript + Vite 5 + Tailwind, PWA), para pasar
después al marco de TI copiando, no rehaciendo.

## 1. Flujo

1. **Subir** un CSV o Excel (`.xlsx`).
2. **Definir columnas:** se muestra la tabla del archivo y sobre el título de
   cada columna hay un selector con su rol (sección 2).
3. **Configurar:** base de salida, jornada, almuerzo, días hábiles, tiempos de
   servicio y número de cuadrillas (o «automático»).
4. **Generar:** agrupa, reparte entre cuadrillas equilibrando el tiempo de
   trabajo, ordena cada ruta y arma el cronograma por días.
5. **Resultado:** mapa, rutas con los **totales de cada columna sumada** y
   cronograma; se descarga en Excel o CSV.

## 2. Definir columnas

Vista previa de las primeras filas. Sobre cada título, un selector:

```
┌──────────────┬──────────────┬──────────────┬──────────────┬──────────────┐
│ [ID      ▾]  │ [Grupo   ▾]  │ [Sumar   ▾]  │ [Latitud ▾]  │ [Longitud ▾] │
│ ID_APOYO     │ ID_Trafo     │ Clientes     │ Lat          │ Lon          │
├──────────────┼──────────────┼──────────────┼──────────────┼──────────────┤
│ A-001        │ T-55         │ 4            │ 15.4880      │ -87.9798     │
│ …            │ …            │ …            │ …            │ …            │
└──────────────┴──────────────┴──────────────┴──────────────┴──────────────┘
```

**Roles únicos:** se usan en una sola columna. Una vez asignado, en los demás
selectores aparece deshabilitado con el nombre de la columna que lo tiene
(«Latitud · en Lat»).

| Rol                | Obligatorio | Uso                                                                                                                                                                            |
| ------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ID                 | Sí          | Identifica cada punto                                                                                                                                                          |
| Latitud            | Sí¹         |                                                                                                                                                                                |
| Longitud           | Sí¹         |                                                                                                                                                                                |
| Coordenadas        | Sí¹         | Una sola columna «lat,lon»; excluye Latitud y Longitud                                                                                                                         |
| Nombre             | No          | Texto que se ve en el mapa y en el cronograma                                                                                                                                  |
| Grupo              | No          | Junta los puntos que se visitan a pie (antes: ID_Transformador)                                                                                                                |
| Tipo               | No          | Al elegirlo se pregunta qué valor marca el punto principal del grupo, donde para el vehículo (antes: «Transformador»). Sin él, se usa el punto más cercano al centro del grupo |
| Tiempo de servicio | No          | Minutos por punto que vienen en el archivo                                                                                                                                     |

¹ Latitud y Longitud, o Coordenadas.

**Roles repetibles:** se usan en todas las columnas que hagan falta.

| Rol     | Uso                                                                                                                                                  |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sumar   | Cargas, deudas, moras, cantidades… Se suma por grupo, ruta, día y total. Opcional: «suma tiempo», con minutos por unidad (antes: clientes × 2,5 min) |
| Mostrar | Columna que se lleva al resultado y se ve en el detalle, sin calcular nada                                                                           |
| Ignorar | Valor por defecto; no se usa ni se exporta                                                                                                           |

Al cargar el archivo se proponen roles por el nombre de la columna (`lat`,
`latitud`, `lon`, `id`…), y el usuario los corrige. La última definición se
recuerda **solo en ese navegador** para el siguiente archivo con las mismas
columnas.

Validaciones antes de generar: los obligatorios están definidos, las
coordenadas son números dentro de Honduras (latitud 12 a 17, longitud −90 a
−83) y las columnas sumadas son números. Las filas con error se listan y se
pueden excluir.

## 3. Cálculo

Se mantiene el modelo de dos niveles del sistema actual:

- **Dentro del grupo (a pie):** matriz de tiempos a pie, vecino más cercano y
  2‑opt.
- **Entre grupos (vehículo):** reparto entre cuadrillas y orden de cada ruta.

**Tiempo de servicio de un grupo** = fijo por grupo + tiempo de cada punto
(columna o fijo) + Σ (sumable × minutos por unidad) + caminata.

Mejoras sobre la versión actual:

- El reparto equilibra **horas de trabajo**, no cantidad de grupos.
- Sin tope de 4 cuadrillas; colores generados.
- «Automático»: cuántas cuadrillas hacen falta para terminar en N días.
- El cálculo corre en el navegador (Web Worker) como regla pura en `shared/`,
  probada aparte.
- Lectura de CSV con comillas y separador `,` o `;`; Excel con SheetJS.

## 4. Privacidad y motor de ruteo

**El archivo nunca sale del navegador.** Deudas, moras, nombres y demás
columnas no se envían al servidor. Al servidor solo van **coordenadas** para
pedir tiempos y trazados.

El navegador **nunca** llama al motor de ruteo ni ve una llave. Todo pasa por
`/api/v1/ruteo`, que:

- exige sesión y el permiso `utcd_rutas_rutas_generar`;
- valida las coordenadas y limita los puntos por pedido;
- limita pedidos por cuenta por minuto y por día;
- si hay llave (secreto en Cloudflare), nunca la devuelve ni la registra;
- no guarda las coordenadas (ver «Caché» abajo).

| Motor                                     | Costo               | Llave        | Notas                                                                              |
| ----------------------------------------- | ------------------- | ------------ | ---------------------------------------------------------------------------------- |
| openrouteservice                          | Gratis con registro | Sí (secreto) | **Recomendado.** Cuota diaria; matrices hasta 3 500 celdas por pedido; tiene a pie |
| OSRM público                              | Gratis              | No           | Respaldo. Demostración sin garantía; prohíbe uso intensivo                         |
| OSRM o Valhalla propio (mapa de Honduras) | Gratis (software)   | No           | Lo mejor a largo plazo; necesita un servidor, se acuerda con TI                    |
| Línea recta × factor                      | Gratis              | No           | Si ningún motor responde                                                           |

**Caché:** para no gastar la cuota, las respuestas del motor se pueden guardar
unos días en el servidor (llave = huella de las coordenadas). Como guarda
trazados, es una decisión a confirmar; sin caché todo funciona igual, solo
consume más cuota.

## 5. Módulos, permisos y perfiles (borrador de `docs/permisos.md`)

Sistema: `utcd_rutas`. Sin alcance por sectores: nada se guarda.

| Módulo                | Permiso                         | Acción                                                   |
| --------------------- | ------------------------------- | -------------------------------------------------------- |
| `utcd_rutas_rutas`    | `utcd_rutas_rutas_generar`      | Subir un archivo, generar rutas y descargar el resultado |
| `utcd_rutas_usuarios` | `utcd_rutas_usuarios_gestionar` | Cuentas y roles (receta §22)                             |

| Perfil        | Permisos                   |
| ------------- | -------------------------- |
| Administrador | Todos                      |
| Usuario       | `utcd_rutas_rutas_generar` |

## 6. Datos (D1)

Solo lo del acceso y el uso, nunca el contenido de los archivos:

- Sesión, usuarios y roles de la receta (§22).
- `auditoria`: evento `RutasGeneradas` con la cuenta, la hora y cuántos puntos
  y cuadrillas, sin coordenadas ni datos del archivo.
- `uso_ruteo`: pedidos por cuenta y día, para el límite.
- `cache_ruteo`, solo si se confirma (sección 4).

## 7. Decisiones

- Se construye en este repositorio; la app anterior queda en `legado/`.
- Caché de ruteo en D1 (Cloudflare), 7 días.
- Motor: openrouteservice con llave como secreto; OSRM de FOSSGIS de respaldo.
