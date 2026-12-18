-- Cache de respuestas del motor de ruteo y uso por cuenta

CREATE TABLE cache_ruteo (
  clave TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('matriz', 'trazado')),
  modo TEXT NOT NULL,
  motor TEXT NOT NULL,
  respuesta TEXT NOT NULL,
  creado_en TEXT NOT NULL,
  expira_en TEXT NOT NULL
);
CREATE INDEX ix_cache_ruteo_expira ON cache_ruteo(expira_en);

CREATE TABLE uso_ruteo (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  periodo TEXT NOT NULL,
  pedidos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario_id, periodo)
);
