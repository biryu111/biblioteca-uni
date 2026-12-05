# 01 · Arquitectura

## Flujo general
El navegador pide una página o llama a la API. El Worker decide: si la ruta empieza por `/api/` la atiende él; si no, entrega el archivo estático mediante `env.ASSETS.fetch(request)`. Los datos viven en D1 y las portadas en R2. El Worker es el único que habla con ambos servicios.

    Navegador ──HTTPS──> Worker biblioteca-uni
                          ├── /api/*  ──> lógica + autenticación
                          │               ├── DB (D1): libros, socios, préstamos
                          │               └── BUCKET (R2): portadas
                          └── resto  ──> ASSETS (public/)

## Por qué cada servicio de Cloudflare
- **Workers:** una sola unidad de cómputo sin servidores que mantener, con el HTTPS incluido en `workers.dev`.
- **Assets estáticos:** el frontend sale del mismo Worker, así no hace falta otro servicio ni CORS.
- **D1:** los datos son relacionales (un préstamo une un libro y un socio) y necesitan restricciones y transacciones.
- **R2:** las portadas son archivos; no corresponde guardarlas en la base.
- **Secretos:** la contraseña y la clave de firma quedan fuera del código.

## Estructura de archivos

    Examen Final Laboratorio Arquitectura/
    ├── MDs/                  (00-contexto, 01-arquitectura, 02-ui-stitch, 03-plan-y-pruebas)
    ├── Extra/                (diseno-stitch/, capturas y material de apoyo)
    ├── package.json          (wrangler como dependencia local)
    ├── wrangler.jsonc
    ├── schema.sql
    ├── .dev.vars.example     (solo nombres de variables, sin valores)
    ├── .dev.vars             (solo local con valores reales, NO subir)
    ├── .gitignore            (.dev.vars, node_modules, .wrangler)
    ├── src/index.js          (router, API, autenticación, R2; puede dividirse en módulos si crece)
    └── public/
        ├── index.html        (catálogo público)
        ├── admin.html        (login y panel)
        ├── styles.css
        └── js/ catalogo.js · admin.js

## wrangler.jsonc

    {
      "name": "biblioteca-uni",
      "main": "src/index.js",
      "compatibility_date": "<fecha admitida por la versión instalada de Wrangler>",
      "assets": { "directory": "./public", "binding": "ASSETS", "run_worker_first": ["/api/*"] },
      "d1_databases": [
        { "binding": "DB", "database_name": "biblioteca-uni-db", "database_id": "7a5d31dd-f0f6-4995-b540-aa1e4113e2f0" }
      ],
      "r2_buckets": [
        { "binding": "BUCKET", "bucket_name": "biblioteca-uni-portadas" }
      ]
    }

El UUID es el real de `biblioteca-uni-db`. El binding del bucket se llama `BUCKET`: ignora el nombre que sugiere Wrangler al crearlo.

## schema.sql
Crear el archivo **exactamente así**. Las pruebas dependen de estos datos. Se puede ejecutar varias veces sin duplicar nada (ya se probó dos veces en SQLite, con las restricciones y la coherencia de ejemplares).

```sql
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
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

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
```

Valores esperados con los datos de prueba: LIB-001 con 2 disponibles, LIB-002 con 0, LIB-003 con 2, LIB-004 con 4, LIB-005 con 3 y LIB-006 con 1. La socia S-001 tiene 2 préstamos activos, S-002 tiene 1 vencido y S-003 ninguno. Las fechas de los préstamos de prueba son relativas a la fecha de ejecución del script.

## API
Todas las respuestas son JSON con la forma `{ "error": "mensaje" }` cuando fallan. Códigos: 400 validación, 401 sin sesión, 404 no existe, 405 método no permitido (con cabecera `Allow`), 409 regla de negocio, 413 archivo grande, 415 tipo no admitido, 500 error interno sin revelar detalles.

**Públicas**
- `GET /api/libros` con `q` (busca en título, autor y código), `categoria` y `disponibles=1`. Devuelve `{ "libros": [...] }` ordenado por título, con `portada_url` (o `null`).
- `GET /api/libros/:id`
- `GET /api/portadas/:key`: entrega el objeto de R2 con su `Content-Type` y `Cache-Control: public, max-age=86400`.
- `GET /api/estadisticas`: `libros`, `ejemplares_disponibles`, `prestamos_activos`, `prestamos_vencidos`.
- `GET /api/sesion`: `{ "admin": true|false }`.
- `POST /api/login` con `{ "password": "..." }`: 200 y cookie, o 401.
- `POST /api/logout`

**Solo bibliotecario (401 sin sesión)**
- `POST /api/libros` (201), `PUT /api/libros/:id`, `DELETE /api/libros/:id` (409 si tiene préstamos activos; borra también su portada en R2).
- `POST /api/libros/:id/portada`: multipart, campo `portada`, máximo 2 MB, solo JPEG, PNG o WebP verificando la firma del archivo, no solo el tipo declarado. Reemplaza y borra la portada anterior.
- `GET /api/socios`, `POST /api/socios`
- `GET /api/prestamos?estado=activos|vencidos|todos`
- `POST /api/prestamos` con `{ "socio_codigo", "libro_codigo" }`
- `POST /api/prestamos/:id/devolver`

Rutas `/api/` inexistentes devuelven 404 JSON.

## Reglas de negocio
- El plazo de préstamo es de 7 días. Las fechas se guardan en UTC con formato `YYYY-MM-DD`.
- Un socio puede tener como máximo 3 préstamos activos.
- No se presta si el libro no tiene ejemplares disponibles.
- No se presta a un socio que tenga un préstamo vencido, ni a un socio inactivo.
- Prestar resta 1 a `ejemplares_disponibles` y devolver suma 1. Ambas operaciones se hacen con `DB.batch([...])`, que es transaccional. La restricción `CHECK` del esquema es la segunda defensa si algo falla.
- El estado de un préstamo se **calcula en la consulta**: `devuelto` si tiene `fecha_devolucion`; `vencido` si `fecha_vencimiento < date('now')`; si no, `activo`.

## Seguridad
- **Autenticación:** una contraseña de bibliotecario en el secreto `ADMIN_PASSWORD`, comparada en tiempo constante. La sesión es una cookie `sid` cuyo contenido (con expiración) se firma con HMAC-SHA256 usando `SESSION_SECRET` (Web Crypto). Atributos: `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=28800` y `Secure` cuando la URL es `https` (en `http://localhost` no se pone).
- **CSRF:** además de `SameSite=Strict`, las operaciones que modifican datos verifican que `Origin` coincida con el host.
- **Inyección:** solo consultas con `.bind()`. En el frontend, pintar datos con `textContent`, no con `innerHTML`.
- **Cabeceras:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` y una `Content-Security-Policy` restrictiva (`default-src 'self'`). Si se usan Google Fonts, añadir únicamente sus dos dominios.
- **Sin configurar:** si falta un secreto, el login responde 503 con un mensaje claro y no deja entrar a nadie.
- **Mejora futura (no implementar ahora):** límite de intentos de login con las reglas de limitación de peticiones de Cloudflare y usuarios con roles propios.
