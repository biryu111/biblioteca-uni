# Biblioteca Universitaria

Sistema web para la gestión de una biblioteca universitaria desplegado en Cloudflare, compuesto por dos vistas integradas en un mismo Worker:

- **Catálogo público (`/`):** permite a cualquier visitante buscar libros por título, autor o código, filtrar por categoría y disponibilidad, y consultar el detalle de cada ejemplar sin necesidad de iniciar sesión.
- **Panel de bibliotecario (`/admin.html`):** acceso protegido para administrar el catálogo de libros (incluyendo portadas), registrar socios, emitir préstamos, registrar devoluciones y monitorear préstamos vencidos.

**URL pública:** https://biblioteca-uni.biryu-semana05.workers.dev

---

## Arquitectura

La aplicación funciona sobre un único **Cloudflare Worker** (`biblioteca-uni`) en JavaScript sin frameworks externos. El Worker atiende todas las rutas `/api/*` y delega el resto al binding de archivos estáticos (`ASSETS` desde `./public`).

```text
Navegador ──HTTPS──> Worker (biblioteca-uni)
                       ├── /api/*  ──> Router + Autenticación + Reglas de negocio
                       │                 ├── DB (D1: biblioteca-uni-db) ──> libros, socios, préstamos
                       │                 └── BUCKET (R2: biblioteca-uni-portadas) ──> imágenes de portada
                       └── resto   ──> ASSETS (./public) ──> index.html, admin.html, styles.css, js/
```

### Estructura del proyecto

- `src/index.js`: enrutador, endpoints de API, autenticación HMAC, validación de archivos y servicio de assets.
- `public/`: interfaz estática (`index.html`, `admin.html`, `styles.css`, `js/catalogo.js`, `js/admin.js`).
- `schema.sql`: definición de tablas, índices y datos iniciales reproducibles para D1.
- `wrangler.jsonc`: configuración del Worker y bindings (`ASSETS`, `DB`, `BUCKET`).
- `.dev.vars.example`: plantilla de variables secretas para ejecución local.

---

## Endpoints principales

### Públicos
- `GET /api/libros`: lista libros ordenados por título; admite `q`, `categoria` y `disponibles=1`.
- `GET /api/libros/:id`: detalle de un libro.
- `GET /api/portadas/:key`: entrega la portada almacenada en R2 con `Content-Type` y caché pública.
- `GET /api/estadisticas`: totales de libros, ejemplares disponibles, préstamos activos y préstamos vencidos.
- `GET /api/sesion`: indica si existe sesión de bibliotecario activa (`{ "admin": true|false }`).
- `POST /api/login`: inicia sesión y emite la cookie firmada.
- `POST /api/logout`: cierra la sesión actual.

### Bibliotecario (requieren sesión válida)
- `POST /api/libros`, `PUT /api/libros/:id`, `DELETE /api/libros/:id`: administración de libros (impide eliminar libros con préstamos activos y borra su portada en R2).
- `POST /api/libros/:id/portada`: subida/reemplazo de portada en R2 (`multipart/form-data`, campo `portada`, máximo 2 MB, JPEG/PNG/WebP).
- `GET /api/socios`, `POST /api/socios`: listado y registro de socios.
- `GET /api/prestamos?estado=activos|vencidos|todos`: consulta de préstamos con estado calculado en SQL.
- `POST /api/prestamos`: registra un préstamo (`socio_codigo`, `libro_codigo`).
- `POST /api/prestamos/:id/devolver`: registra la devolución de un préstamo.

---

## Reglas de negocio

- El plazo estándar de cada préstamo es de **7 días** (fechas UTC en formato `YYYY-MM-DD`).
- Un socio puede tener como máximo **3 préstamos activos** simultáneamente.
- No se permite prestar si el libro no tiene ejemplares disponibles (`ejemplares_disponibles <= 0`).
- No se permite prestar a un socio inactivo ni a un socio que tenga algún préstamo vencido.
- Prestar descuenta `1` a `ejemplares_disponibles` y devolver suma `1`, ambos de forma transaccional mediante `DB.batch([...])` y respaldados por restricciones `CHECK` en D1.
- El estado del préstamo se calcula en la consulta SQL: `devuelto` si tiene `fecha_devolucion`, `vencido` si `fecha_vencimiento < date('now')`, o `activo` en caso contrario.

---

## Medidas de seguridad

- **Autenticación y sesión:** la contraseña del bibliotecario vive en el secreto `ADMIN_PASSWORD` y se compara en tiempo constante mediante resúmenes SHA-256. La cookie `sid` se firma con HMAC-SHA256 (`SESSION_SECRET`) e incluye `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=28800` y `Secure` bajo HTTPS. Si falta algún secreto, `/api/login` responde `503`.
- **Protección CSRF:** además de `SameSite=Strict`, las peticiones que modifican datos validan que la cabecera `Origin` coincida con el host y rechazan solicitudes `cross-site`.
- **Prevención de inyección:** todas las consultas a D1 usan sentencias preparadas con `.bind()`. En el frontend, los datos de la API se renderizan exclusivamente con `textContent` y creación de nodos DOM (sin `innerHTML`).
- **Cabeceras HTTP:** todas las respuestas incluyen `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` y una `Content-Security-Policy` restrictiva (`default-src 'self'`, más los orígenes de Google Fonts).
- **Validación de archivos:** al subir portadas se verifica el límite de 2 MB y los bytes de firma reales (JPEG, PNG o WebP), no solo el tipo MIME declarado.

---

## Ejecución en local

1. Instala las dependencias locales:
   ```powershell
   npm install
   ```
2. Crea el archivo `.dev.vars` a partir de `.dev.vars.example` y asigna tus propios valores para `ADMIN_PASSWORD` y `SESSION_SECRET` (este archivo está en `.gitignore` y nunca debe subirse al repositorio). Puedes generar un `SESSION_SECRET` aleatorio con:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Aplica el esquema y los datos iniciales en la base D1 local:
   ```powershell
   npx wrangler d1 execute biblioteca-uni-db --local --file=./schema.sql
   ```
4. Inicia el servidor de desarrollo local:
   ```powershell
   npx wrangler dev
   ```

---

## Despliegue en Cloudflare

1. Aplica el esquema en la base D1 remota:
   ```powershell
   npx wrangler d1 execute biblioteca-uni-db --remote --file=./schema.sql
   ```
2. Despliega el Worker y los archivos estáticos:
   ```powershell
   npx wrangler deploy
   ```
3. Configura los secretos en producción (ingresándolos directamente en la terminal):
   ```powershell
   npx wrangler secret put ADMIN_PASSWORD
   npx wrangler secret put SESSION_SECRET
   ```
