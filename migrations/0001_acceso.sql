-- Cuentas, sesiones, roles, permisos, auditoria y configuracion

CREATE TABLE usuarios (
  id TEXT PRIMARY KEY,
  usuario TEXT NOT NULL UNIQUE COLLATE NOCASE,
  correo TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL DEFAULT '',
  hash_password TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'activa', 'inactiva', 'rechazada')),
  debe_cambiar_password INTEGER NOT NULL DEFAULT 0 CHECK (debe_cambiar_password IN (0, 1)),
  motivo_rechazo TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  ultimo_ingreso_en TEXT
);

CREATE TABLE sesiones (
  token_hash TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  creado_en TEXT NOT NULL,
  expira_en TEXT NOT NULL
);
CREATE INDEX ix_sesiones_usuario ON sesiones(usuario_id);

CREATE TABLE intentos_login (
  clave TEXT PRIMARY KEY,
  fallos INTEGER NOT NULL DEFAULT 0,
  desde TEXT NOT NULL,
  bloqueado_hasta TEXT
);

CREATE TABLE permisos (
  codigo TEXT PRIMARY KEY,
  modulo TEXT NOT NULL,
  nombre TEXT NOT NULL
);

CREATE TABLE roles (
  codigo TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  descripcion TEXT NOT NULL DEFAULT '',
  sistema INTEGER NOT NULL DEFAULT 0 CHECK (sistema IN (0, 1)),
  creado_en TEXT NOT NULL,
  eliminado_en TEXT,
  eliminado_por TEXT,
  motivo_eliminado TEXT
);
CREATE UNIQUE INDEX ux_roles_nombre ON roles(nombre COLLATE NOCASE) WHERE eliminado_en IS NULL;

CREATE TABLE rol_permisos (
  rol_codigo TEXT NOT NULL REFERENCES roles(codigo) ON DELETE CASCADE,
  permiso_codigo TEXT NOT NULL REFERENCES permisos(codigo) ON DELETE CASCADE,
  PRIMARY KEY (rol_codigo, permiso_codigo)
);

CREATE TABLE usuario_roles (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  rol_codigo TEXT NOT NULL REFERENCES roles(codigo),
  PRIMARY KEY (usuario_id, rol_codigo)
);

CREATE TABLE auditoria (
  id TEXT PRIMARY KEY,
  evento TEXT NOT NULL,
  modulo TEXT NOT NULL,
  registro_id TEXT NOT NULL,
  usuario TEXT NOT NULL,
  en TEXT NOT NULL,
  antes TEXT,
  despues TEXT
);
CREATE INDEX ix_auditoria_registro ON auditoria(modulo, registro_id, en);

CREATE TABLE configuracion (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
INSERT INTO configuracion (clave, valor) VALUES ('zona_horaria', 'America/Tegucigalpa');
