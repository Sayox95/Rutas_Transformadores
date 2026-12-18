# Módulos, permisos y perfiles · utcd_rutas

Única fuente en el código: `shared/permisos.ts`. El servidor siembra esta tabla
al arrancar.

## Módulos y permisos

| Módulo                           | Permiso                         | Qué permite                                                                  | Rutas                                                                                     |
| -------------------------------- | ------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `utcd_rutas_rutas` (Rutas)       | `utcd_rutas_rutas_generar`      | Subir un archivo, generar rutas y descargarlas                               | `POST /api/v1/ruteo/matriz`, `POST /api/v1/ruteo/trazado`, `POST /api/v1/rutas/generadas` |
| `utcd_rutas_usuarios` (Usuarios) | `utcd_rutas_usuarios_gestionar` | Aprobar solicitudes, crear y editar cuentas, dar roles y crear roles propios | `/api/v1/usuarios/**`                                                                     |

Rutas sin permiso:

| Ruta                                   | Acceso      | Por qué                  |
| -------------------------------------- | ----------- | ------------------------ |
| `POST /api/v1/sesion/login`            | Público     | Ingreso                  |
| `POST /api/v1/sesion/solicitar-cuenta` | Público     | Solicitud de cuenta      |
| `GET /api/v1/sesion/yo`                | Solo sesión | Datos y permisos propios |
| `POST /api/v1/sesion/logout`           | Solo sesión | Cerrar la sesión propia  |
| `POST /api/v1/sesion/cambiar-password` | Solo sesión | Contraseña propia        |

## Perfiles del sistema

| Perfil        | Código                     | Permisos                   |
| ------------- | -------------------------- | -------------------------- |
| Administrador | `utcd_rutas_administrador` | Todos                      |
| Usuario       | `utcd_rutas_usuario`       | `utcd_rutas_rutas_generar` |

Los perfiles propios los crea el administrador en Administración → Roles.

## Eventos de auditoría

`CuentaSolicitada`, `CuentaCreada`, `CuentaEditada`, `CuentaAprobada`,
`CuentaRechazada`, `CuentaDesactivada`, `CuentaActivada`,
`PasswordRestablecida`, `PasswordCambiada`, `SesionesCerradas`, `RolCreado`,
`RolEditado`, `RolEliminado` y `RutasGeneradas` (solo cantidades: puntos,
grupos, cuadrillas y días; nunca datos del archivo).
