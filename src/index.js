// Worker principal de Biblioteca Universitaria: router, API pública, cuentas de lectores, panel de bibliotecario, D1, R2 y assets.

// Cabeceras de seguridad aplicadas a todas las respuestas (API y archivos estáticos).
const CABECERAS_SEGURIDAD = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:;"
};

const NOMBRE_COOKIE_SESION = "sid";
const NOMBRE_COOKIE_LECTOR = "uid";
const DURACION_SESION_SEG = 28800; // 8 horas
const MAX_TAMANO_PORTADA = 2 * 1024 * 1024; // 2 MB
const PBKDF2_ITERACIONES = 100000;

/**
 * Adjunta las cabeceras de seguridad a una respuesta existente sin perder las originales.
 */
function conCabecerasSeguridad(response) {
  const headers = new Headers(response.headers);
  for (const [clave, valor] of Object.entries(CABECERAS_SEGURIDAD)) {
    headers.set(clave, valor);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

/**
 * Construye una respuesta JSON con cabeceras de seguridad.
 */
function responderJson(datos, status = 200, cabecerasExtra = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    ...CABECERAS_SEGURIDAD,
    ...cabecerasExtra
  });
  return new Response(JSON.stringify(datos), { status, headers });
}

/**
 * Construye una respuesta de error JSON con el formato estándar { "error": "mensaje" }.
 */
function responderError(status, mensaje, cabecerasExtra = {}) {
  return responderJson({ error: mensaje }, status, cabecerasExtra);
}

/**
 * Lee el cuerpo JSON de una petición devolviendo null si es inválido.
 */
async function leerJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/**
 * Convierte un ArrayBuffer o Uint8Array a Base64URL sin relleno.
 */
function aBase64Url(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binario = "";
  for (let i = 0; i < bytes.length; i++) {
    binario += String.fromCharCode(bytes[i]);
  }
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Decodifica una cadena Base64URL a Uint8Array.
 */
function desdeBase64Url(texto) {
  const base64 = texto.replace(/-/g, "+").replace(/_/g, "/");
  const relleno = base64.length % 4 === 0 ? "" : "=".repeat(4 - (base64.length % 4));
  const binario = atob(base64 + relleno);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) {
    bytes[i] = binario.charCodeAt(i);
  }
  return bytes;
}

/**
 * Compara dos arreglos de bytes en tiempo constante.
 */
function compararBytesTiempoConstante(bytesA, bytesB) {
  if (bytesA.length !== bytesB.length) return false;
  let diferencia = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diferencia |= bytesA[i] ^ bytesB[i];
  }
  return diferencia === 0;
}

/**
 * Compara dos cadenas en tiempo constante mediante sus resúmenes SHA-256.
 */
async function compararTiempoConstante(a, b) {
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(String(a))),
    crypto.subtle.digest("SHA-256", encoder.encode(String(b)))
  ]);
  return compararBytesTiempoConstante(new Uint8Array(hashA), new Uint8Array(hashB));
}

/**
 * Deriva un hash de 256 bits usando PBKDF2-SHA256 con 100000 iteraciones.
 */
async function derivarHashPassword(password, saltBytes) {
  const clave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: PBKDF2_ITERACIONES,
      hash: "SHA-256"
    },
    clave,
    256
  );
  return new Uint8Array(bits);
}

/**
 * Importa la clave HMAC-SHA256 a partir de SESSION_SECRET.
 */
async function obtenerClaveHmac(secret, usos) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usos
  );
}

/**
 * Firma un objeto de sesión con HMAC-SHA256 y expiración.
 */
async function firmarPayloadSesion(secret, datos) {
  const exp = Math.floor(Date.now() / 1000) + DURACION_SESION_SEG;
  const payload = aBase64Url(new TextEncoder().encode(JSON.stringify({ ...datos, exp })));
  const clave = await obtenerClaveHmac(secret, ["sign"]);
  const firma = await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(payload));
  return `${payload}.${aBase64Url(firma)}`;
}

/**
 * Extrae una cookie por nombre desde la cabecera Cookie.
 */
function obtenerCookie(request, nombre) {
  const cookieHeader = request.headers.get("Cookie");
  if (!cookieHeader) return null;
  const partes = cookieHeader.split(";");
  for (const parte of partes) {
    const idx = parte.indexOf("=");
    if (idx === -1) continue;
    const k = parte.slice(0, idx).trim();
    if (k === nombre) {
      return parte.slice(idx + 1).trim();
    }
  }
  return null;
}

/**
 * Verifica una cookie firmada con HMAC-SHA256 y devuelve su payload o null.
 */
async function leerTokenSesion(request, env, nombreCookie) {
  if (!env.SESSION_SECRET) return null;
  const token = obtenerCookie(request, nombreCookie);
  if (!token) return null;

  const partes = token.split(".");
  if (partes.length !== 2) return null;
  const [payloadB64, firmaB64] = partes;
  if (!payloadB64 || !firmaB64) return null;

  try {
    const clave = await obtenerClaveHmac(env.SESSION_SECRET, ["verify"]);
    const valida = await crypto.subtle.verify(
      "HMAC",
      clave,
      desdeBase64Url(firmaB64),
      new TextEncoder().encode(payloadB64)
    );
    if (!valida) return null;

    const datos = JSON.parse(new TextDecoder().decode(desdeBase64Url(payloadB64)));
    const ahora = Math.floor(Date.now() / 1000);
    if (typeof datos?.exp !== "number" || datos.exp <= ahora) return null;
    return datos;
  } catch {
    return null;
  }
}

async function verificarSesionAdmin(request, env) {
  const datos = await leerTokenSesion(request, env, NOMBRE_COOKIE_SESION);
  return datos?.role === "admin";
}

async function verificarSesionLector(request, env) {
  const datos = await leerTokenSesion(request, env, NOMBRE_COOKIE_LECTOR);
  if (datos?.role === "lector" && Number.isInteger(datos?.socio_id)) {
    return datos.socio_id;
  }
  return null;
}

/**
 * Construye la cabecera Set-Cookie para una cookie de sesión.
 */
function construirCookie(request, nombre, valor, maxAge) {
  const url = new URL(request.url);
  const partes = [
    `${nombre}=${valor}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/",
    `Max-Age=${maxAge}`
  ];
  if (url.protocol === "https:") {
    partes.push("Secure");
  }
  return partes.join("; ");
}

/**
 * Verifica la cabecera Origin (y Sec-Fetch-Site) en operaciones que modifican datos.
 * Si Origin está presente, debe coincidir exactamente con el host de la petición.
 */
function verificarOrigen(request) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (origin) {
    try {
      if (new URL(origin).host !== url.host) {
        return false;
      }
    } catch {
      return false;
    }
  }
  const secFetchSite = request.headers.get("Sec-Fetch-Site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }
  return true;
}

function esCorreoValido(email) {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function esPasswordValida(password) {
  return typeof password === "string" && password.length >= 8 && password.length <= 128;
}

/**
 * Detecta el tipo real de imagen verificando los bytes de firma del archivo.
 */
function detectarTipoImagen(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: "image/jpeg", ext: "jpg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { contentType: "image/png", ext: "png" };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { contentType: "image/webp", ext: "webp" };
  }
  return null;
}

function formatearLibro(fila) {
  return {
    id: fila.id,
    codigo: fila.codigo,
    titulo: fila.titulo,
    autor: fila.autor,
    categoria: fila.categoria,
    anio: fila.anio,
    ejemplares_total: fila.ejemplares_total,
    ejemplares_disponibles: fila.ejemplares_disponibles,
    portada_key: fila.portada_key,
    portada_url: fila.portada_key
      ? `/api/portadas/${encodeURIComponent(fila.portada_key)}`
      : null,
    creado_en: fila.creado_en
  };
}

// --- Manejadores públicos ---

async function manejarListarLibros(request, env) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() || "";
  const categoria = url.searchParams.get("categoria")?.trim() || "";
  const disponibles = url.searchParams.get("disponibles")?.trim() || "";

  const condiciones = [];
  const params = [];

  if (q) {
    condiciones.push("(titulo LIKE ? OR autor LIKE ? OR codigo LIKE ?)");
    const patron = `%${q}%`;
    params.push(patron, patron, patron);
  }

  if (categoria && categoria.toLowerCase() !== "todas") {
    condiciones.push("categoria = ?");
    params.push(categoria);
  }

  if (disponibles === "1" || disponibles === "true") {
    condiciones.push("ejemplares_disponibles > 0");
  }

  const where = condiciones.length > 0 ? `WHERE ${condiciones.join(" AND ")}` : "";
  const sql = `
    SELECT id, codigo, titulo, autor, categoria, anio,
           ejemplares_total, ejemplares_disponibles, portada_key, creado_en
    FROM libros
    ${where}
    ORDER BY titulo COLLATE NOCASE ASC
  `;

  let stmt = env.DB.prepare(sql);
  if (params.length > 0) {
    stmt = stmt.bind(...params);
  }

  const { results } = await stmt.all();
  return responderJson({ libros: (results || []).map(formatearLibro) });
}

async function manejarObtenerLibro(idParam, env) {
  if (!/^\d+$/.test(idParam)) {
    return responderError(400, "Identificador de libro inválido");
  }
  const id = Number(idParam);
  const fila = await env.DB.prepare(
    `SELECT id, codigo, titulo, autor, categoria, anio,
            ejemplares_total, ejemplares_disponibles, portada_key, creado_en
     FROM libros
     WHERE id = ?`
  )
    .bind(id)
    .first();

  if (!fila) {
    return responderError(404, "Libro no encontrado");
  }

  return responderJson({ libro: formatearLibro(fila) });
}

async function manejarObtenerPortada(keyParam, env) {
  let key;
  try {
    key = decodeURIComponent(keyParam);
  } catch {
    return responderError(400, "Clave de portada inválida");
  }

  if (!key || key.includes("..")) {
    return responderError(400, "Clave de portada inválida");
  }

  const objeto = await env.BUCKET.get(key);
  if (!objeto) {
    return responderError(404, "Portada no encontrada");
  }

  const headers = new Headers(CABECERAS_SEGURIDAD);
  headers.set(
    "Content-Type",
    objeto.httpMetadata?.contentType || "application/octet-stream"
  );
  headers.set("Cache-Control", "public, max-age=86400");

  return new Response(objeto.body, { status: 200, headers });
}

async function manejarEstadisticas(env) {
  const [resLibros, resPrestamos] = await Promise.all([
    env.DB.prepare(
      `SELECT COUNT(*) AS libros,
              COALESCE(SUM(ejemplares_disponibles), 0) AS ejemplares_disponibles
       FROM libros`
    ).first(),
    env.DB.prepare(
      `SELECT SUM(CASE WHEN fecha_devolucion IS NULL THEN 1 ELSE 0 END) AS prestamos_activos,
              SUM(CASE WHEN fecha_devolucion IS NULL AND fecha_vencimiento < date('now') THEN 1 ELSE 0 END) AS prestamos_vencidos
       FROM prestamos`
    ).first()
  ]);

  return responderJson({
    libros: Number(resLibros?.libros ?? 0),
    ejemplares_disponibles: Number(resLibros?.ejemplares_disponibles ?? 0),
    prestamos_activos: Number(resPrestamos?.prestamos_activos ?? 0),
    prestamos_vencidos: Number(resPrestamos?.prestamos_vencidos ?? 0)
  });
}

async function manejarSesion(request, env) {
  const admin = await verificarSesionAdmin(request, env);
  return responderJson({ admin });
}

async function manejarLogin(request, env) {
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
    return responderError(503, "Autenticación no configurada en el servidor");
  }

  const cuerpo = await leerJson(request);
  if (!cuerpo || typeof cuerpo.password !== "string" || !cuerpo.password) {
    return responderError(400, "Debes enviar la contraseña");
  }

  const coincide = await compararTiempoConstante(cuerpo.password, env.ADMIN_PASSWORD);
  if (!coincide) {
    return responderError(401, "Contraseña incorrecta");
  }

  const token = await firmarPayloadSesion(env.SESSION_SECRET, { role: "admin" });
  return responderJson(
    { admin: true },
    200,
    { "Set-Cookie": construirCookie(request, NOMBRE_COOKIE_SESION, token, DURACION_SESION_SEG) }
  );
}

async function manejarLogout(request) {
  return responderJson(
    { admin: false },
    200,
    { "Set-Cookie": construirCookie(request, NOMBRE_COOKIE_SESION, "", 0) }
  );
}

// --- Manejadores de cuentas de lectores ---

async function manejarRegistroCuenta(request, env) {
  if (!env.SESSION_SECRET) {
    return responderError(503, "Autenticación no configurada en el servidor");
  }

  const cuerpo = await leerJson(request);
  if (!cuerpo) {
    return responderError(400, "Cuerpo JSON inválido");
  }

  const nombre = String(cuerpo.nombre || "").trim();
  const escuela = String(cuerpo.escuela || "").trim();
  const email = String(cuerpo.email || "").trim().toLowerCase();
  const password = cuerpo.password;

  if (!nombre || !escuela || !email) {
    return responderError(400, "Nombre, escuela y correo son obligatorios");
  }
  if (!esCorreoValido(email)) {
    return responderError(400, "El formato del correo electrónico no es válido");
  }
  if (!esPasswordValida(password)) {
    return responderError(400, "La contraseña debe tener entre 8 y 128 caracteres");
  }

  const existente = await env.DB.prepare(
    "SELECT id FROM socios WHERE LOWER(email) = ?"
  )
    .bind(email)
    .first();

  if (existente) {
    return responderError(409, "Ya existe una cuenta registrada con ese correo");
  }

  const salBytes = crypto.getRandomValues(new Uint8Array(16));
  const hashBytes = await derivarHashPassword(password, salBytes);
  const passwordSalt = aBase64Url(salBytes);
  const passwordHash = aBase64Url(hashBytes);

  const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(id), 0) AS max_id FROM socios").first();
  let numero = Number(maxRow?.max_id ?? 0) + 1;
  let codigo = `S-${String(numero).padStart(3, "0")}`;

  // Garantiza unicidad si ya existiera un código manual con ese formato.
  for (let intento = 0; intento < 10; intento++) {
    const colision = await env.DB.prepare("SELECT id FROM socios WHERE codigo = ?")
      .bind(codigo)
      .first();
    if (!colision) break;
    numero += 1;
    codigo = `S-${String(numero).padStart(3, "0")}`;
  }

  try {
    const res = await env.DB.prepare(
      `INSERT INTO socios (codigo, nombre, escuela, email, activo, password_hash, password_salt, limite_prestamos)
       VALUES (?, ?, ?, ?, 1, ?, ?, 3)`
    )
      .bind(codigo, nombre, escuela, email, passwordHash, passwordSalt)
      .run();

    const socioId = res.meta?.last_row_id;
    const socio = await env.DB.prepare(
      "SELECT id, codigo, nombre, escuela, email, activo, limite_prestamos FROM socios WHERE id = ?"
    )
      .bind(socioId)
      .first();

    const token = await firmarPayloadSesion(env.SESSION_SECRET, {
      role: "lector",
      socio_id: socio.id
    });

    return responderJson(
      { socio },
      201,
      { "Set-Cookie": construirCookie(request, NOMBRE_COOKIE_LECTOR, token, DURACION_SESION_SEG) }
    );
  } catch (err) {
    if (String(err.message || "").includes("UNIQUE")) {
      return responderError(409, "Ya existe una cuenta con ese correo o código");
    }
    throw err;
  }
}

async function manejarLoginCuenta(request, env) {
  if (!env.SESSION_SECRET) {
    return responderError(503, "Autenticación no configurada en el servidor");
  }

  const cuerpo = await leerJson(request);
  if (!cuerpo) {
    return responderError(400, "Cuerpo JSON inválido");
  }

  const email = String(cuerpo.email || "").trim().toLowerCase();
  const password = cuerpo.password;

  if (!email || typeof password !== "string" || !password) {
    return responderError(400, "Debes enviar correo y contraseña");
  }

  const socio = await env.DB.prepare(
    `SELECT id, codigo, nombre, escuela, email, activo, limite_prestamos, password_hash, password_salt
     FROM socios
     WHERE LOWER(email) = ?`
  )
    .bind(email)
    .first();

  if (!socio || !socio.password_hash || !socio.password_salt) {
    return responderError(401, "Correo o contraseña incorrectos");
  }

  const salBytes = desdeBase64Url(socio.password_salt);
  const hashEsperado = desdeBase64Url(socio.password_hash);
  const hashCalculado = await derivarHashPassword(password, salBytes);

  if (!compararBytesTiempoConstante(hashCalculado, hashEsperado)) {
    return responderError(401, "Correo o contraseña incorrectos");
  }

  if (socio.activo !== 1) {
    return responderError(403, "Tu cuenta de socio está inactiva");
  }

  const token = await firmarPayloadSesion(env.SESSION_SECRET, {
    role: "lector",
    socio_id: socio.id
  });

  const socioPublico = {
    id: socio.id,
    codigo: socio.codigo,
    nombre: socio.nombre,
    escuela: socio.escuela,
    email: socio.email,
    activo: socio.activo,
    limite_prestamos: socio.limite_prestamos
  };

  return responderJson(
    { socio: socioPublico },
    200,
    { "Set-Cookie": construirCookie(request, NOMBRE_COOKIE_LECTOR, token, DURACION_SESION_SEG) }
  );
}

async function manejarLogoutCuenta(request) {
  return responderJson(
    { ok: true },
    200,
    { "Set-Cookie": construirCookie(request, NOMBRE_COOKIE_LECTOR, "", 0) }
  );
}

async function manejarObtenerCuenta(socioId, env) {
  const socio = await env.DB.prepare(
    "SELECT id, codigo, nombre, escuela, email, activo, limite_prestamos FROM socios WHERE id = ?"
  )
    .bind(socioId)
    .first();

  if (!socio) {
    return responderError(401, "Sesión de lector inválida");
  }

  const [resPrestamos, resSolicitudes] = await Promise.all([
    env.DB.prepare(
      `SELECT p.id, p.libro_id, p.fecha_prestamo, p.fecha_vencimiento,
              l.codigo AS libro_codigo, l.titulo AS libro_titulo,
              CASE
                WHEN p.fecha_vencimiento < date('now') THEN 'vencido'
                ELSE 'activo'
              END AS estado
       FROM prestamos p
       JOIN libros l ON l.id = p.libro_id
       WHERE p.socio_id = ? AND p.fecha_devolucion IS NULL
       ORDER BY p.fecha_vencimiento ASC`
    )
      .bind(socioId)
      .all(),
    env.DB.prepare(
      `SELECT s.id, s.libro_id, s.estado, s.creado_en, s.resuelto_en,
              l.codigo AS libro_codigo, l.titulo AS libro_titulo
       FROM solicitudes s
       JOIN libros l ON l.id = s.libro_id
       WHERE s.socio_id = ?
       ORDER BY s.id DESC`
    )
      .bind(socioId)
      .all()
  ]);

  return responderJson({
    socio,
    limite_prestamos: socio.limite_prestamos,
    prestamos_activos: resPrestamos.results || [],
    solicitudes: resSolicitudes.results || []
  });
}

async function manejarCrearSolicitud(socioId, request, env) {
  const cuerpo = await leerJson(request);
  if (!cuerpo) {
    return responderError(400, "Cuerpo JSON inválido");
  }

  const libroId = Number(cuerpo.libro_id);
  if (!Number.isInteger(libroId) || libroId <= 0) {
    return responderError(400, "Identificador de libro inválido");
  }

  const socio = await env.DB.prepare(
    "SELECT id, activo, limite_prestamos FROM socios WHERE id = ?"
  )
    .bind(socioId)
    .first();

  if (!socio) {
    return responderError(401, "Sesión de lector inválida");
  }
  if (socio.activo !== 1) {
    return responderError(409, "Tu cuenta de socio está inactiva");
  }

  const libro = await env.DB.prepare(
    "SELECT id, codigo, titulo, ejemplares_disponibles FROM libros WHERE id = ?"
  )
    .bind(libroId)
    .first();

  if (!libro) {
    return responderError(404, "Libro no encontrado");
  }
  if (libro.ejemplares_disponibles <= 0) {
    return responderError(409, "No hay ejemplares disponibles de este libro");
  }

  const yaPendiente = await env.DB.prepare(
    "SELECT id FROM solicitudes WHERE socio_id = ? AND libro_id = ? AND estado = 'pendiente'"
  )
    .bind(socioId, libroId)
    .first();

  if (yaPendiente) {
    return responderError(409, "Ya tienes una solicitud pendiente para este libro");
  }

  const [resPrestamos, resPendientes] = await Promise.all([
    env.DB.prepare(
      `SELECT COUNT(*) AS activos,
              COALESCE(SUM(CASE WHEN fecha_vencimiento < date('now') THEN 1 ELSE 0 END), 0) AS vencidos
       FROM prestamos
       WHERE socio_id = ? AND fecha_devolucion IS NULL`
    )
      .bind(socioId)
      .first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS pendientes FROM solicitudes WHERE socio_id = ? AND estado = 'pendiente'"
    )
      .bind(socioId)
      .first()
  ]);

  if (Number(resPrestamos?.vencidos ?? 0) > 0) {
    return responderError(409, "Tienes un préstamo vencido; devuélvelo antes de solicitar otro");
  }

  const activos = Number(resPrestamos?.activos ?? 0);
  const pendientes = Number(resPendientes?.pendientes ?? 0);
  if (activos + pendientes >= socio.limite_prestamos) {
    return responderError(
      409,
      `Alcanzaste tu límite de ${socio.limite_prestamos} entre préstamos activos y solicitudes pendientes`
    );
  }

  try {
    const res = await env.DB.prepare(
      "INSERT INTO solicitudes (libro_id, socio_id) VALUES (?, ?)"
    )
      .bind(libroId, socioId)
      .run();

    const solicitud = await env.DB.prepare(
      `SELECT s.id, s.libro_id, s.socio_id, s.estado, s.creado_en, s.resuelto_en,
              l.codigo AS libro_codigo, l.titulo AS libro_titulo
       FROM solicitudes s
       JOIN libros l ON l.id = s.libro_id
       WHERE s.id = ?`
    )
      .bind(res.meta?.last_row_id)
      .first();

    return responderJson({ solicitud }, 201);
  } catch (err) {
    if (String(err.message || "").includes("UNIQUE")) {
      return responderError(409, "Ya tienes una solicitud pendiente para este libro");
    }
    throw err;
  }
}

async function manejarCancelarSolicitud(idParam, socioId, env) {
  if (!/^\d+$/.test(idParam)) {
    return responderError(400, "Identificador de solicitud inválido");
  }
  const id = Number(idParam);

  const solicitud = await env.DB.prepare(
    "SELECT id, socio_id, estado FROM solicitudes WHERE id = ?"
  )
    .bind(id)
    .first();

  if (!solicitud) {
    return responderError(404, "Solicitud no encontrada");
  }
  if (solicitud.socio_id !== socioId) {
    return responderError(403, "No puedes cancelar solicitudes de otro socio");
  }
  if (solicitud.estado !== "pendiente") {
    return responderError(409, "Solo se pueden cancelar solicitudes pendientes");
  }

  await env.DB.prepare(
    "UPDATE solicitudes SET estado = 'cancelada', resuelto_en = datetime('now') WHERE id = ? AND estado = 'pendiente'"
  )
    .bind(id)
    .run();

  return responderJson({ ok: true, id });
}

// --- Manejadores de bibliotecario (requieren sesión admin) ---

async function manejarCrearLibro(request, env) {
  const cuerpo = await leerJson(request);
  if (!cuerpo) {
    return responderError(400, "Cuerpo JSON inválido");
  }

  const codigo = String(cuerpo.codigo || "").trim();
  const titulo = String(cuerpo.titulo || "").trim();
  const autor = String(cuerpo.autor || "").trim();
  const categoria = String(cuerpo.categoria || "").trim();
  const anio =
    cuerpo.anio === null || cuerpo.anio === undefined || cuerpo.anio === ""
      ? null
      : Number(cuerpo.anio);
  const ejemplaresTotal = Number(cuerpo.ejemplares_total);

  if (!codigo || !titulo || !autor || !categoria) {
    return responderError(400, "Código, título, autor y categoría son obligatorios");
  }
  if (anio !== null && (!Number.isInteger(anio) || anio < 1000 || anio > 2100)) {
    return responderError(400, "Año inválido (debe estar entre 1000 y 2100)");
  }
  if (!Number.isInteger(ejemplaresTotal) || ejemplaresTotal <= 0) {
    return responderError(400, "Los ejemplares totales deben ser un entero mayor que 0");
  }

  try {
    const res = await env.DB.prepare(
      `INSERT INTO libros (codigo, titulo, autor, categoria, anio, ejemplares_total, ejemplares_disponibles)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(codigo, titulo, autor, categoria, anio, ejemplaresTotal, ejemplaresTotal)
      .run();

    const nuevoId = res.meta?.last_row_id;
    const fila = await env.DB.prepare(
      `SELECT id, codigo, titulo, autor, categoria, anio,
              ejemplares_total, ejemplares_disponibles, portada_key, creado_en
       FROM libros WHERE id = ?`
    )
      .bind(nuevoId)
      .first();

    return responderJson({ libro: formatearLibro(fila) }, 201);
  } catch (err) {
    if (String(err.message || "").includes("UNIQUE")) {
      return responderError(409, "Ya existe un libro con ese código");
    }
    throw err;
  }
}

async function manejarActualizarLibro(idParam, request, env) {
  if (!/^\d+$/.test(idParam)) {
    return responderError(400, "Identificador de libro inválido");
  }
  const id = Number(idParam);

  const actual = await env.DB.prepare(
    `SELECT id, codigo, titulo, autor, categoria, anio, ejemplares_total, ejemplares_disponibles
     FROM libros WHERE id = ?`
  )
    .bind(id)
    .first();

  if (!actual) {
    return responderError(404, "Libro no encontrado");
  }

  const cuerpo = await leerJson(request);
  if (!cuerpo) {
    return responderError(400, "Cuerpo JSON inválido");
  }

  const codigo = String(cuerpo.codigo ?? actual.codigo).trim();
  const titulo = String(cuerpo.titulo ?? actual.titulo).trim();
  const autor = String(cuerpo.autor ?? actual.autor).trim();
  const categoria = String(cuerpo.categoria ?? actual.categoria).trim();
  const anio =
    cuerpo.anio === undefined
      ? actual.anio
      : cuerpo.anio === null || cuerpo.anio === ""
        ? null
        : Number(cuerpo.anio);
  const nuevoTotal =
    cuerpo.ejemplares_total === undefined
      ? actual.ejemplares_total
      : Number(cuerpo.ejemplares_total);

  if (!codigo || !titulo || !autor || !categoria) {
    return responderError(400, "Código, título, autor y categoría son obligatorios");
  }
  if (anio !== null && (!Number.isInteger(anio) || anio < 1000 || anio > 2100)) {
    return responderError(400, "Año inválido (debe estar entre 1000 y 2100)");
  }
  if (!Number.isInteger(nuevoTotal) || nuevoTotal <= 0) {
    return responderError(400, "Los ejemplares totales deben ser un entero mayor que 0");
  }

  const prestados = actual.ejemplares_total - actual.ejemplares_disponibles;
  if (nuevoTotal < prestados) {
    return responderError(
      409,
      "No se puede reducir el total por debajo de los ejemplares prestados"
    );
  }
  const nuevosDisponibles = nuevoTotal - prestados;

  try {
    await env.DB.prepare(
      `UPDATE libros
       SET codigo = ?, titulo = ?, autor = ?, categoria = ?, anio = ?,
           ejemplares_total = ?, ejemplares_disponibles = ?
       WHERE id = ?`
    )
      .bind(codigo, titulo, autor, categoria, anio, nuevoTotal, nuevosDisponibles, id)
      .run();

    const fila = await env.DB.prepare(
      `SELECT id, codigo, titulo, autor, categoria, anio,
              ejemplares_total, ejemplares_disponibles, portada_key, creado_en
       FROM libros WHERE id = ?`
    )
      .bind(id)
      .first();

    return responderJson({ libro: formatearLibro(fila) });
  } catch (err) {
    if (String(err.message || "").includes("UNIQUE")) {
      return responderError(409, "Ya existe otro libro con ese código");
    }
    throw err;
  }
}

async function manejarEliminarLibro(idParam, env) {
  if (!/^\d+$/.test(idParam)) {
    return responderError(400, "Identificador de libro inválido");
  }
  const id = Number(idParam);

  const libro = await env.DB.prepare(
    "SELECT id, portada_key FROM libros WHERE id = ?"
  )
    .bind(id)
    .first();

  if (!libro) {
    return responderError(404, "Libro no encontrado");
  }

  const activos = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM prestamos WHERE libro_id = ? AND fecha_devolucion IS NULL"
  )
    .bind(id)
    .first();

  if (Number(activos?.total ?? 0) > 0) {
    return responderError(409, "No se puede eliminar un libro con préstamos activos");
  }

  try {
    await env.DB.prepare("DELETE FROM libros WHERE id = ?").bind(id).run();
  } catch (err) {
    if (String(err.message || "").includes("FOREIGN KEY")) {
      return responderError(
        409,
        "No se puede eliminar el libro porque tiene historial de préstamos o solicitudes"
      );
    }
    throw err;
  }

  if (libro.portada_key) {
    await env.BUCKET.delete(libro.portada_key);
  }

  return responderJson({ ok: true });
}

async function manejarSubirPortada(idParam, request, env) {
  if (!/^\d+$/.test(idParam)) {
    return responderError(400, "Identificador de libro inválido");
  }
  const id = Number(idParam);

  const libro = await env.DB.prepare(
    "SELECT id, portada_key FROM libros WHERE id = ?"
  )
    .bind(id)
    .first();

  if (!libro) {
    return responderError(404, "Libro no encontrado");
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return responderError(400, "Se esperaba multipart/form-data");
  }

  const archivo = formData.get("portada");
  if (!archivo || typeof archivo === "string" || archivo.size === 0) {
    return responderError(400, "Debes adjuntar un archivo en el campo 'portada'");
  }

  if (archivo.size > MAX_TAMANO_PORTADA) {
    return responderError(413, "La portada supera el tamaño máximo permitido de 2 MB");
  }

  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (bytes.length > MAX_TAMANO_PORTADA) {
    return responderError(413, "La portada supera el tamaño máximo permitido de 2 MB");
  }

  const tipoDetectado = detectarTipoImagen(bytes);
  if (!tipoDetectado) {
    return responderError(
      415,
      "Tipo de archivo no admitido: solo se aceptan imágenes JPEG, PNG o WebP válidas"
    );
  }

  const nuevaKey = `portadas/${id}-${crypto.randomUUID()}.${tipoDetectado.ext}`;
  await env.BUCKET.put(nuevaKey, bytes, {
    httpMetadata: { contentType: tipoDetectado.contentType }
  });

  await env.DB.prepare("UPDATE libros SET portada_key = ? WHERE id = ?")
    .bind(nuevaKey, id)
    .run();

  if (libro.portada_key && libro.portada_key !== nuevaKey) {
    await env.BUCKET.delete(libro.portada_key);
  }

  const actualizado = await env.DB.prepare(
    `SELECT id, codigo, titulo, autor, categoria, anio,
            ejemplares_total, ejemplares_disponibles, portada_key, creado_en
     FROM libros WHERE id = ?`
  )
    .bind(id)
    .first();

  return responderJson({ libro: formatearLibro(actualizado) });
}

async function manejarListarSocios(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, codigo, nombre, escuela, email, activo, limite_prestamos FROM socios ORDER BY codigo ASC"
  ).all();
  return responderJson({ socios: results || [] });
}

async function manejarCrearSocio(request, env) {
  const cuerpo = await leerJson(request);
  if (!cuerpo) {
    return responderError(400, "Cuerpo JSON inválido");
  }

  const codigo = String(cuerpo.codigo || "").trim();
  const nombre = String(cuerpo.nombre || "").trim();
  const escuela = String(cuerpo.escuela || "").trim();
  const email = cuerpo.email ? String(cuerpo.email).trim().toLowerCase() : null;
  const activo = cuerpo.activo === 0 || cuerpo.activo === false ? 0 : 1;
  const limite =
    cuerpo.limite_prestamos === undefined ? 3 : Number(cuerpo.limite_prestamos);

  if (!codigo || !nombre || !escuela) {
    return responderError(400, "Código, nombre y escuela son obligatorios");
  }
  if (email && !esCorreoValido(email)) {
    return responderError(400, "El formato del correo electrónico no es válido");
  }
  if (!Number.isInteger(limite) || limite < 1 || limite > 10) {
    return responderError(400, "El límite de préstamos debe ser un entero entre 1 y 10");
  }

  try {
    const res = await env.DB.prepare(
      "INSERT INTO socios (codigo, nombre, escuela, email, activo, limite_prestamos) VALUES (?, ?, ?, ?, ?, ?)"
    )
      .bind(codigo, nombre, escuela, email, activo, limite)
      .run();

    const socio = await env.DB.prepare(
      "SELECT id, codigo, nombre, escuela, email, activo, limite_prestamos FROM socios WHERE id = ?"
    )
      .bind(res.meta?.last_row_id)
      .first();

    return responderJson({ socio }, 201);
  } catch (err) {
    if (String(err.message || "").includes("UNIQUE")) {
      return responderError(409, "Ya existe un socio con ese código o correo");
    }
    throw err;
  }
}

async function manejarActualizarSocio(idParam, request, env) {
  if (!/^\d+$/.test(idParam)) {
    return responderError(400, "Identificador de socio inválido");
  }
  const id = Number(idParam);

  const actual = await env.DB.prepare(
    "SELECT id, codigo, nombre, escuela, email, activo, limite_prestamos FROM socios WHERE id = ?"
  )
    .bind(id)
    .first();

  if (!actual) {
    return responderError(404, "Socio no encontrado");
  }

  const cuerpo = await leerJson(request);
  if (!cuerpo) {
    return responderError(400, "Cuerpo JSON inválido");
  }

  const limite =
    cuerpo.limite_prestamos === undefined
      ? actual.limite_prestamos
      : Number(cuerpo.limite_prestamos);
  const activo =
    cuerpo.activo === undefined
      ? actual.activo
      : cuerpo.activo === 0 || cuerpo.activo === false
        ? 0
        : cuerpo.activo === 1 || cuerpo.activo === true
          ? 1
          : null;

  if (!Number.isInteger(limite) || limite < 1 || limite > 10) {
    return responderError(400, "El límite de préstamos debe ser un entero entre 1 y 10");
  }
  if (activo === null) {
    return responderError(400, "El campo activo debe ser 0 o 1");
  }

  await env.DB.prepare(
    "UPDATE socios SET limite_prestamos = ?, activo = ? WHERE id = ?"
  )
    .bind(limite, activo, id)
    .run();

  const socio = await env.DB.prepare(
    "SELECT id, codigo, nombre, escuela, email, activo, limite_prestamos FROM socios WHERE id = ?"
  )
    .bind(id)
    .first();

  return responderJson({ socio });
}

async function manejarListarPrestamos(request, env) {
  const url = new URL(request.url);
  const estado = (url.searchParams.get("estado") || "activos").toLowerCase();

  let filtro = "";
  if (estado === "activos") {
    filtro = "WHERE p.fecha_devolucion IS NULL";
  } else if (estado === "vencidos") {
    filtro = "WHERE p.fecha_devolucion IS NULL AND p.fecha_vencimiento < date('now')";
  } else if (estado !== "todos") {
    return responderError(400, "Filtro de estado inválido (usa activos, vencidos o todos)");
  }

  const sql = `
    SELECT p.id, p.libro_id, p.socio_id, p.fecha_prestamo, p.fecha_vencimiento, p.fecha_devolucion,
           l.codigo AS libro_codigo, l.titulo AS libro_titulo,
           s.codigo AS socio_codigo, s.nombre AS socio_nombre,
           CASE
             WHEN p.fecha_devolucion IS NOT NULL THEN 'devuelto'
             WHEN p.fecha_vencimiento < date('now') THEN 'vencido'
             ELSE 'activo'
           END AS estado
    FROM prestamos p
    JOIN libros l ON l.id = p.libro_id
    JOIN socios s ON s.id = p.socio_id
    ${filtro}
    ORDER BY p.id DESC
  `;

  const { results } = await env.DB.prepare(sql).all();
  return responderJson({ prestamos: results || [] });
}

async function manejarCrearPrestamo(request, env) {
  const cuerpo = await leerJson(request);
  if (!cuerpo) {
    return responderError(400, "Cuerpo JSON inválido");
  }

  const socioCodigo = String(cuerpo.socio_codigo || "").trim();
  const libroCodigo = String(cuerpo.libro_codigo || "").trim();
  if (!socioCodigo || !libroCodigo) {
    return responderError(400, "Debes indicar socio_codigo y libro_codigo");
  }

  const socio = await env.DB.prepare(
    "SELECT id, codigo, nombre, activo, limite_prestamos FROM socios WHERE codigo = ?"
  )
    .bind(socioCodigo)
    .first();

  if (!socio) {
    return responderError(404, "Socio no encontrado");
  }
  if (socio.activo !== 1) {
    return responderError(409, "El socio está inactivo y no puede recibir préstamos");
  }

  const libro = await env.DB.prepare(
    "SELECT id, codigo, titulo, ejemplares_disponibles FROM libros WHERE codigo = ?"
  )
    .bind(libroCodigo)
    .first();

  if (!libro) {
    return responderError(404, "Libro no encontrado");
  }
  if (libro.ejemplares_disponibles <= 0) {
    return responderError(409, "No hay ejemplares disponibles de este libro");
  }

  const resumenSocio = await env.DB.prepare(
    `SELECT COUNT(*) AS activos,
            COALESCE(SUM(CASE WHEN fecha_vencimiento < date('now') THEN 1 ELSE 0 END), 0) AS vencidos
     FROM prestamos
     WHERE socio_id = ? AND fecha_devolucion IS NULL`
  )
    .bind(socio.id)
    .first();

  if (Number(resumenSocio?.vencidos ?? 0) > 0) {
    return responderError(409, "El socio tiene un préstamo vencido");
  }
  if (Number(resumenSocio?.activos ?? 0) >= socio.limite_prestamos) {
    return responderError(
      409,
      `El socio ya alcanzó su límite de ${socio.limite_prestamos} préstamos activos`
    );
  }

  const resultados = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO prestamos (libro_id, socio_id, fecha_prestamo, fecha_vencimiento)
       VALUES (?, ?, date('now'), date('now', '+7 days'))`
    ).bind(libro.id, socio.id),
    env.DB.prepare(
      `UPDATE libros
       SET ejemplares_disponibles = ejemplares_disponibles - 1
       WHERE id = ? AND ejemplares_disponibles > 0`
    ).bind(libro.id)
  ]);

  const nuevoId = resultados[0]?.meta?.last_row_id;
  const prestamo = await env.DB.prepare(
    `SELECT p.id, p.libro_id, p.socio_id, p.fecha_prestamo, p.fecha_vencimiento, p.fecha_devolucion,
            l.codigo AS libro_codigo, l.titulo AS libro_titulo,
            s.codigo AS socio_codigo, s.nombre AS socio_nombre,
            'activo' AS estado
     FROM prestamos p
     JOIN libros l ON l.id = p.libro_id
     JOIN socios s ON s.id = p.socio_id
     WHERE p.id = ?`
  )
    .bind(nuevoId)
    .first();

  return responderJson({ prestamo }, 201);
}

async function manejarDevolverPrestamo(idParam, env) {
  if (!/^\d+$/.test(idParam)) {
    return responderError(400, "Identificador de préstamo inválido");
  }
  const id = Number(idParam);

  const prestamo = await env.DB.prepare(
    "SELECT id, libro_id, fecha_devolucion FROM prestamos WHERE id = ?"
  )
    .bind(id)
    .first();

  if (!prestamo) {
    return responderError(404, "Préstamo no encontrado");
  }
  if (prestamo.fecha_devolucion !== null) {
    return responderError(409, "El préstamo ya fue devuelto");
  }

  await env.DB.batch([
    env.DB.prepare(
      "UPDATE prestamos SET fecha_devolucion = date('now') WHERE id = ? AND fecha_devolucion IS NULL"
    ).bind(id),
    env.DB.prepare(
      `UPDATE libros
       SET ejemplares_disponibles = ejemplares_disponibles + 1
       WHERE id = ? AND ejemplares_disponibles < ejemplares_total`
    ).bind(prestamo.libro_id)
  ]);

  return responderJson({ ok: true, id });
}

async function manejarListarSolicitudes(request, env) {
  const url = new URL(request.url);
  const estado = (url.searchParams.get("estado") || "").trim().toLowerCase();
  const estadosValidos = ["pendiente", "aprobada", "rechazada", "cancelada"];

  let where = "";
  const params = [];
  if (estado && estado !== "todas" && estado !== "todos") {
    if (!estadosValidos.includes(estado)) {
      return responderError(400, "Estado de solicitud inválido");
    }
    where = "WHERE sol.estado = ?";
    params.push(estado);
  }

  const sql = `
    SELECT sol.id, sol.libro_id, sol.socio_id, sol.estado, sol.creado_en, sol.resuelto_en,
           l.codigo AS libro_codigo, l.titulo AS libro_titulo, l.ejemplares_disponibles,
           s.codigo AS socio_codigo, s.nombre AS socio_nombre, s.activo AS socio_activo, s.limite_prestamos
    FROM solicitudes sol
    JOIN libros l ON l.id = sol.libro_id
    JOIN socios s ON s.id = sol.socio_id
    ${where}
    ORDER BY sol.id DESC
  `;

  let stmt = env.DB.prepare(sql);
  if (params.length > 0) {
    stmt = stmt.bind(...params);
  }
  const { results } = await stmt.all();
  return responderJson({ solicitudes: results || [] });
}

async function manejarAprobarSolicitud(idParam, env) {
  if (!/^\d+$/.test(idParam)) {
    return responderError(400, "Identificador de solicitud inválido");
  }
  const id = Number(idParam);

  const solicitud = await env.DB.prepare(
    "SELECT id, libro_id, socio_id, estado FROM solicitudes WHERE id = ?"
  )
    .bind(id)
    .first();

  if (!solicitud) {
    return responderError(404, "Solicitud no encontrada");
  }
  if (solicitud.estado !== "pendiente") {
    return responderError(409, "La solicitud ya fue resuelta");
  }

  const [socio, libro, resumenSocio] = await Promise.all([
    env.DB.prepare("SELECT id, activo, limite_prestamos FROM socios WHERE id = ?")
      .bind(solicitud.socio_id)
      .first(),
    env.DB.prepare("SELECT id, ejemplares_disponibles FROM libros WHERE id = ?")
      .bind(solicitud.libro_id)
      .first(),
    env.DB.prepare(
      `SELECT COUNT(*) AS activos,
              COALESCE(SUM(CASE WHEN fecha_vencimiento < date('now') THEN 1 ELSE 0 END), 0) AS vencidos
       FROM prestamos
       WHERE socio_id = ? AND fecha_devolucion IS NULL`
    )
      .bind(solicitud.socio_id)
      .first()
  ]);

  if (!socio || socio.activo !== 1) {
    return responderError(409, "El socio está inactivo y no puede recibir préstamos");
  }
  if (!libro || libro.ejemplares_disponibles <= 0) {
    return responderError(409, "No hay ejemplares disponibles de este libro");
  }
  if (Number(resumenSocio?.vencidos ?? 0) > 0) {
    return responderError(409, "El socio tiene un préstamo vencido");
  }
  if (Number(resumenSocio?.activos ?? 0) >= socio.limite_prestamos) {
    return responderError(
      409,
      `El socio ya alcanzó su límite de ${socio.limite_prestamos} préstamos activos`
    );
  }

  // Operación transaccional: aprobar solicitud, crear préstamo a 7 días y descontar ejemplar.
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE solicitudes SET estado = 'aprobada', resuelto_en = datetime('now') WHERE id = ? AND estado = 'pendiente'"
    ).bind(id),
    env.DB.prepare(
      `INSERT INTO prestamos (libro_id, socio_id, fecha_prestamo, fecha_vencimiento)
       VALUES (?, ?, date('now'), date('now', '+7 days'))`
    ).bind(solicitud.libro_id, solicitud.socio_id),
    env.DB.prepare(
      `UPDATE libros
       SET ejemplares_disponibles = ejemplares_disponibles - 1
       WHERE id = ? AND ejemplares_disponibles > 0`
    ).bind(solicitud.libro_id)
  ]);

  return responderJson({ ok: true, id });
}

async function manejarRechazarSolicitud(idParam, env) {
  if (!/^\d+$/.test(idParam)) {
    return responderError(400, "Identificador de solicitud inválido");
  }
  const id = Number(idParam);

  const solicitud = await env.DB.prepare(
    "SELECT id, estado FROM solicitudes WHERE id = ?"
  )
    .bind(id)
    .first();

  if (!solicitud) {
    return responderError(404, "Solicitud no encontrada");
  }
  if (solicitud.estado !== "pendiente") {
    return responderError(409, "La solicitud ya fue resuelta");
  }

  await env.DB.prepare(
    "UPDATE solicitudes SET estado = 'rechazada', resuelto_en = datetime('now') WHERE id = ? AND estado = 'pendiente'"
  )
    .bind(id)
    .run();

  return responderJson({ ok: true, id });
}

// --- Enrutador principal ---

async function exigirAdmin(request, env) {
  const esAdmin = await verificarSesionAdmin(request, env);
  if (!esAdmin) {
    return responderError(401, "Sesión de bibliotecario requerida");
  }
  return null;
}

async function enrutarApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // Protección CSRF mediante verificación de Origin en operaciones que modifican datos.
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    if (!verificarOrigen(request)) {
      return responderError(403, "Origen no permitido");
    }
  }

  // Cuentas de lectores
  if (path === "/api/cuenta/registro") {
    if (method === "POST") return manejarRegistroCuenta(request, env);
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }
  if (path === "/api/cuenta/login") {
    if (method === "POST") return manejarLoginCuenta(request, env);
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }
  if (path === "/api/cuenta/logout") {
    if (method === "POST") return manejarLogoutCuenta(request);
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }
  if (path === "/api/cuenta") {
    if (method === "GET") {
      const socioId = await verificarSesionLector(request, env);
      if (!socioId) return responderError(401, "Sesión de lector requerida");
      return manejarObtenerCuenta(socioId, env);
    }
    return responderError(405, "Método no permitido", { Allow: "GET" });
  }

  // Solicitudes (lector y bibliotecario)
  const matchCancelarSol = path.match(/^\/api\/solicitudes\/([^/]+)\/cancelar$/);
  if (matchCancelarSol) {
    if (method === "POST") {
      const socioId = await verificarSesionLector(request, env);
      if (!socioId) return responderError(401, "Sesión de lector requerida");
      return manejarCancelarSolicitud(matchCancelarSol[1], socioId, env);
    }
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }

  const matchAprobarSol = path.match(/^\/api\/solicitudes\/([^/]+)\/aprobar$/);
  if (matchAprobarSol) {
    if (method === "POST") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarAprobarSolicitud(matchAprobarSol[1], env);
    }
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }

  const matchRechazarSol = path.match(/^\/api\/solicitudes\/([^/]+)\/rechazar$/);
  if (matchRechazarSol) {
    if (method === "POST") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarRechazarSolicitud(matchRechazarSol[1], env);
    }
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }

  if (path === "/api/solicitudes") {
    if (method === "GET") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarListarSolicitudes(request, env);
    }
    if (method === "POST") {
      const socioId = await verificarSesionLector(request, env);
      if (!socioId) return responderError(401, "Sesión de lector requerida");
      return manejarCrearSolicitud(socioId, request, env);
    }
    return responderError(405, "Método no permitido", { Allow: "GET, POST" });
  }

  // /api/libros
  if (path === "/api/libros") {
    if (method === "GET") return manejarListarLibros(request, env);
    if (method === "POST") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarCrearLibro(request, env);
    }
    return responderError(405, "Método no permitido", { Allow: "GET, POST" });
  }

  // /api/libros/:id/portada
  const matchPortadaLibro = path.match(/^\/api\/libros\/([^/]+)\/portada$/);
  if (matchPortadaLibro) {
    if (method === "POST") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarSubirPortada(matchPortadaLibro[1], request, env);
    }
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }

  // /api/libros/:id
  const matchLibro = path.match(/^\/api\/libros\/([^/]+)$/);
  if (matchLibro) {
    if (method === "GET") return manejarObtenerLibro(matchLibro[1], env);
    if (method === "PUT") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarActualizarLibro(matchLibro[1], request, env);
    }
    if (method === "DELETE") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarEliminarLibro(matchLibro[1], env);
    }
    return responderError(405, "Método no permitido", { Allow: "GET, PUT, DELETE" });
  }

  // /api/portadas/:key
  const matchPortada = path.match(/^\/api\/portadas\/(.+)$/);
  if (matchPortada) {
    if (method === "GET") return manejarObtenerPortada(matchPortada[1], env);
    return responderError(405, "Método no permitido", { Allow: "GET" });
  }

  // /api/estadisticas
  if (path === "/api/estadisticas") {
    if (method === "GET") return manejarEstadisticas(env);
    return responderError(405, "Método no permitido", { Allow: "GET" });
  }

  // /api/sesion
  if (path === "/api/sesion") {
    if (method === "GET") return manejarSesion(request, env);
    return responderError(405, "Método no permitido", { Allow: "GET" });
  }

  // /api/login
  if (path === "/api/login") {
    if (method === "POST") return manejarLogin(request, env);
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }

  // /api/logout
  if (path === "/api/logout") {
    if (method === "POST") return manejarLogout(request);
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }

  // /api/socios/:id
  const matchSocio = path.match(/^\/api\/socios\/([^/]+)$/);
  if (matchSocio) {
    if (method === "PUT") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarActualizarSocio(matchSocio[1], request, env);
    }
    return responderError(405, "Método no permitido", { Allow: "PUT" });
  }

  // /api/socios
  if (path === "/api/socios") {
    if (method === "GET") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarListarSocios(env);
    }
    if (method === "POST") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarCrearSocio(request, env);
    }
    return responderError(405, "Método no permitido", { Allow: "GET, POST" });
  }

  // /api/prestamos/:id/devolver
  const matchDevolver = path.match(/^\/api\/prestamos\/([^/]+)\/devolver$/);
  if (matchDevolver) {
    if (method === "POST") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarDevolverPrestamo(matchDevolver[1], env);
    }
    return responderError(405, "Método no permitido", { Allow: "POST" });
  }

  // /api/prestamos
  if (path === "/api/prestamos") {
    if (method === "GET") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarListarPrestamos(request, env);
    }
    if (method === "POST") {
      const denegado = await exigirAdmin(request, env);
      return denegado || manejarCrearPrestamo(request, env);
    }
    return responderError(405, "Método no permitido", { Allow: "GET, POST" });
  }

  return responderError(404, "Ruta de API no encontrada");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        return await enrutarApi(request, env);
      } catch (err) {
        console.error("Error interno en API:", err);
        return responderError(500, "Error interno del servidor");
      }
    }

    // Rutas fuera de /api/ se sirven desde los archivos estáticos (ASSETS).
    const assetResponse = await env.ASSETS.fetch(request);
    return conCabecerasSeguridad(assetResponse);
  }
};
