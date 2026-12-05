-- Esquema de la Biblioteca Universitaria (D1 = SQLite). Se puede ejecutar varias veces sin duplicar datos.

CREATE TABLE IF NOT EXISTS libros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  autor TEXT NOT NULL,
  categoria TEXT NOT NULL,
  anio INTEGER CHECK (anio IS NULL OR anio BETWEEN 1000 AND 2100),
  ejemplares_total INTEGER NOT NULL CHECK (ejemplares_total > 0),
  ejemplares_disponibles INTEGER NOT NULL
    CHECK (ejemplares_disponibles >= 0 AND ejemplares_disponibles <= ejemplares_total),
  portada_key TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS socios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  escuela TEXT NOT NULL,
  email TEXT,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  password_hash TEXT,
  password_salt TEXT,
  limite_prestamos INTEGER NOT NULL DEFAULT 3 CHECK (limite_prestamos BETWEEN 1 AND 10)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_socios_email ON socios(email) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS prestamos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  libro_id INTEGER NOT NULL REFERENCES libros(id),
  socio_id INTEGER NOT NULL REFERENCES socios(id),
  fecha_prestamo TEXT NOT NULL,
  fecha_vencimiento TEXT NOT NULL,
  fecha_devolucion TEXT,
  CHECK (fecha_vencimiento >= fecha_prestamo)
);

CREATE INDEX IF NOT EXISTS idx_prestamos_socio_activo ON prestamos(socio_id) WHERE fecha_devolucion IS NULL;
CREATE INDEX IF NOT EXISTS idx_prestamos_libro ON prestamos(libro_id);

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

-- Datos de prueba reproducibles (INSERT OR IGNORE con ids fijos)
INSERT OR IGNORE INTO libros (id, codigo, titulo, autor, categoria, anio, ejemplares_total, ejemplares_disponibles) VALUES
  (1, 'LIB-001', 'Clean Code', 'Robert C. Martin', 'Software', 2008, 3, 2),
  (2, 'LIB-002', 'Introduction to Algorithms', 'Cormen, Leiserson, Rivest y Stein', 'Algoritmos', 2009, 2, 0),
  (3, 'LIB-003', 'Clean Architecture', 'Robert C. Martin', 'Software', 2017, 2, 2),
  (4, 'LIB-004', 'Cien años de soledad', 'Gabriel García Márquez', 'Literatura', 1967, 4, 4),
  (5, 'LIB-005', 'Redes de computadoras', 'Andrew S. Tanenbaum', 'Redes', 2012, 3, 3),
  (6, 'LIB-006', 'Fundamentos de bases de datos', 'Silberschatz, Korth y Sudarshan', 'Bases de datos', 2014, 1, 1);

INSERT OR IGNORE INTO socios (id, codigo, nombre, escuela) VALUES
  (1, 'S-001', 'Ana Quispe', 'Ingeniería de Sistemas'),
  (2, 'S-002', 'Luis Huamán', 'Ingeniería Civil'),
  (3, 'S-003', 'María Flores', 'Ingeniería de Minas');

INSERT OR IGNORE INTO prestamos (id, libro_id, socio_id, fecha_prestamo, fecha_vencimiento) VALUES
  (1, 1, 1, date('now', '-3 days'),  date('now', '+4 days')),
  (2, 2, 2, date('now', '-12 days'), date('now', '-5 days')),
  (3, 2, 1, date('now', '-2 days'),  date('now', '+5 days'));
