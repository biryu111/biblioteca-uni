-- Migración 001: cuentas de lectores y solicitudes de préstamo (aplicar UNA sola vez sobre la base existente).

ALTER TABLE socios ADD COLUMN password_hash TEXT;
ALTER TABLE socios ADD COLUMN password_salt TEXT;
ALTER TABLE socios ADD COLUMN limite_prestamos INTEGER NOT NULL DEFAULT 3 CHECK (limite_prestamos BETWEEN 1 AND 10);

CREATE UNIQUE INDEX IF NOT EXISTS idx_socios_email ON socios(email) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS solicitudes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  libro_id INTEGER NOT NULL REFERENCES libros(id),
  socio_id INTEGER NOT NULL REFERENCES socios(id),
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'aprobada', 'rechazada', 'cancelada')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelto_en TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_solicitudes_pendiente_unica
  ON solicitudes(socio_id, libro_id) WHERE estado = 'pendiente';
