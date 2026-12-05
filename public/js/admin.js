// Lógica del acceso y panel de bibliotecario: sesión, estadísticas, CRUD de libros, portadas R2, socios y préstamos.

const sessionLoadingEl = document.getElementById("session-loading");
const authViewEl = document.getElementById("auth-view");
const panelViewEl = document.getElementById("panel-view");
const liveEl = document.getElementById("panel-live");

// Controles de login
const loginForm = document.getElementById("login-form");
const pwdInput = document.getElementById("password-input");
const toggleVisBtn = document.getElementById("toggle-visibility");
const visIcon = document.getElementById("visibility-icon");
const errorIcon = document.getElementById("error-icon");
const errorText = document.getElementById("error-text");

// Estado del panel
const estadoPanel = {
  tabActiva: "libros",
  filtroPrestamos: "activos",
  libroEditandoId: null,
  libroPortadaPendienteId: null,
  libros: []
};

/**
 * Muestra un mensaje accesible en la región aria-live del panel.
 */
function anunciar(mensaje, esError = false) {
  liveEl.textContent = mensaje;
  liveEl.className = "live-banner " + (esError ? "is-error" : "is-success");
}

/**
 * Realiza una petición JSON en el mismo origen y extrae el mensaje de error si falla.
 */
async function peticionApi(url, opciones = {}) {
  const resp = await fetch(url, opciones);
  let datos = null;
  try {
    datos = await resp.json();
  } catch {
    datos = null;
  }
  if (!resp.ok) {
    if (resp.status === 401 && url !== "/api/login") {
      mostrarVistaAcceso();
    }
    const err = new Error(datos?.error || `Error HTTP ${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  return datos;
}

function mostrarErrorLogin(mensaje) {
  pwdInput.setAttribute("aria-invalid", "true");
  pwdInput.classList.add("input-error");
  errorIcon.classList.remove("hidden");
  errorText.textContent = mensaje;
}

function limpiarErrorLogin() {
  pwdInput.removeAttribute("aria-invalid");
  pwdInput.classList.remove("input-error");
  errorIcon.classList.add("hidden");
  errorText.textContent = "";
}

function mostrarVistaAcceso() {
  sessionLoadingEl.classList.add("hidden");
  panelViewEl.classList.add("hidden");
  authViewEl.classList.remove("hidden");
  limpiarErrorLogin();
  pwdInput.value = "";
  pwdInput.focus();
}

async function mostrarVistaPanel() {
  sessionLoadingEl.classList.add("hidden");
  authViewEl.classList.add("hidden");
  panelViewEl.classList.remove("hidden");
  await recargarTodoPanel();
}

/**
 * Crea una fila única de estado (cargando, vacío o error) dentro de un tbody.
 */
function pintarFilaEstado(tbody, columnas, mensaje) {
  tbody.replaceChildren();
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = columnas;
  td.className = "body-md text-muted";
  td.textContent = mensaje;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

// --- Estadísticas ---

async function cargarEstadisticas() {
  try {
    const data = await peticionApi("/api/estadisticas");
    document.getElementById("stat-libros").textContent = String(data.libros ?? 0);
    document.getElementById("stat-disponibles").textContent = String(data.ejemplares_disponibles ?? 0);
    document.getElementById("stat-activos").textContent = String(data.prestamos_activos ?? 0);

    const vencidos = Number(data.prestamos_vencidos ?? 0);
    const statVencidos = document.getElementById("stat-vencidos");
    const cardVencidos = document.getElementById("card-vencidos");
    const titleVencidos = document.getElementById("title-vencidos");
    const iconVencidos = document.getElementById("icon-vencidos");
    const descVencidos = document.getElementById("desc-vencidos");

    statVencidos.textContent = String(vencidos);
    const hayVencidos = vencidos > 0;
    cardVencidos.classList.toggle("stat-card-alert", hayVencidos);
    statVencidos.classList.toggle("text-error", hayVencidos);
    titleVencidos.className = "label-md " + (hayVencidos ? "text-error" : "text-muted");
    iconVencidos.className = "material-symbols-outlined " + (hayVencidos ? "text-error" : "text-muted");
    descVencidos.textContent = hayVencidos ? "Requieren seguimiento" : "Sin atrasos";
    descVencidos.className = "body-sm " + (hayVencidos ? "text-error" : "text-muted");
  } catch {
    // Mantiene el último valor si falla la recarga silenciosa.
  }
}

// --- Libros ---

const booksTbody = document.getElementById("books-tbody");
const bookForm = document.getElementById("book-form");
const bookCoverInput = document.getElementById("book-cover-input");
const dropzoneEl = document.getElementById("book-cover-dropzone");
const dropzoneTitle = document.getElementById("dropzone-title");
const rowCoverInput = document.getElementById("row-cover-input");

function limpiarFormularioLibro() {
  estadoPanel.libroEditandoId = null;
  bookForm.reset();
  document.getElementById("book-ejemplares").value = "1";
  document.getElementById("book-submit-btn").textContent = "Guardar libro";
  dropzoneTitle.textContent = "Arrastra la portada aquí";
}

function abrirFormularioEdicion(libro) {
  estadoPanel.libroEditandoId = libro.id;
  document.getElementById("book-codigo").value = libro.codigo;
  document.getElementById("book-categoria").value = libro.categoria;
  document.getElementById("book-titulo").value = libro.titulo;
  document.getElementById("book-autor").value = libro.autor;
  document.getElementById("book-anio").value = libro.anio ?? "";
  document.getElementById("book-ejemplares").value = String(libro.ejemplares_total);
  bookCoverInput.value = "";
  dropzoneTitle.textContent = "Opcional: reemplaza la portada";
  document.getElementById("book-submit-btn").textContent = "Actualizar libro";
  bookForm.classList.remove("hidden");
  document.getElementById("book-codigo").focus();
}

function crearMiniaturaLibro(libro) {
  if (libro.portada_url) {
    const img = document.createElement("img");
    img.src = libro.portada_url;
    img.alt = "Portada de " + libro.titulo;
    img.className = "table-thumb";
    return img;
  }
  const box = document.createElement("div");
  box.className = "table-thumb-placeholder";
  const icono = document.createElement("span");
  icono.className = "material-symbols-outlined icon-sm";
  icono.setAttribute("aria-hidden", "true");
  icono.textContent = "auto_stories";
  box.appendChild(icono);
  return box;
}

async function cargarLibrosPanel() {
  pintarFilaEstado(booksTbody, 6, "Cargando libros…");
  try {
    const data = await peticionApi("/api/libros");
    estadoPanel.libros = Array.isArray(data.libros) ? data.libros : [];
    booksTbody.replaceChildren();

    if (estadoPanel.libros.length === 0) {
      pintarFilaEstado(booksTbody, 6, "No hay libros registrados.");
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const libro of estadoPanel.libros) {
      const tr = document.createElement("tr");

      const tdPortada = document.createElement("td");
      tdPortada.appendChild(crearMiniaturaLibro(libro));

      const tdCodigo = document.createElement("td");
      tdCodigo.className = "body-md text-muted tabular-nums";
      tdCodigo.textContent = libro.codigo;

      const tdTitulo = document.createElement("td");
      tdTitulo.className = "label-lg";
      tdTitulo.textContent = libro.titulo;

      const tdAutor = document.createElement("td");
      tdAutor.className = "body-md text-muted";
      tdAutor.textContent = libro.autor;

      const tdDisp = document.createElement("td");
      tdDisp.className = "tabular-nums";
      const badge = document.createElement("span");
      const hay = libro.ejemplares_disponibles > 0;
      badge.className = "badge " + (hay ? "badge-success" : "badge-error");
      badge.textContent = `${libro.ejemplares_disponibles} / ${libro.ejemplares_total}`;
      tdDisp.appendChild(badge);

      const tdAcciones = document.createElement("td");
      tdAcciones.className = "text-right";
      const wrap = document.createElement("div");
      wrap.className = "row-actions";

      const btnEditar = document.createElement("button");
      btnEditar.type = "button";
      btnEditar.className = "btn btn-sm btn-subtle-primary";
      btnEditar.textContent = "Editar";
      btnEditar.addEventListener("click", () => abrirFormularioEdicion(libro));

      const btnPortada = document.createElement("button");
      btnPortada.type = "button";
      btnPortada.className = "btn btn-sm btn-subtle";
      btnPortada.textContent = "Cambiar portada";
      btnPortada.addEventListener("click", () => {
        estadoPanel.libroPortadaPendienteId = libro.id;
        rowCoverInput.value = "";
        rowCoverInput.click();
      });

      const btnEliminar = document.createElement("button");
      btnEliminar.type = "button";
      btnEliminar.className = "btn btn-sm btn-danger";
      btnEliminar.textContent = "Eliminar";
      btnEliminar.addEventListener("click", () => eliminarLibro(libro));

      wrap.appendChild(btnEditar);
      wrap.appendChild(btnPortada);
      wrap.appendChild(btnEliminar);
      tdAcciones.appendChild(wrap);

      tr.appendChild(tdPortada);
      tr.appendChild(tdCodigo);
      tr.appendChild(tdTitulo);
      tr.appendChild(tdAutor);
      tr.appendChild(tdDisp);
      tr.appendChild(tdAcciones);
      fragment.appendChild(tr);
    }

    booksTbody.appendChild(fragment);
  } catch (err) {
    pintarFilaEstado(booksTbody, 6, "Error al cargar libros: " + err.message);
  }
}

async function subirPortadaLibro(libroId, archivo) {
  const formData = new FormData();
  formData.append("portada", archivo);
  await peticionApi(`/api/libros/${libroId}/portada`, {
    method: "POST",
    body: formData
  });
}

async function eliminarLibro(libro) {
  if (!window.confirm(`¿Eliminar "${libro.titulo}" (${libro.codigo})?`)) {
    return;
  }
  try {
    await peticionApi(`/api/libros/${libro.id}`, { method: "DELETE" });
    anunciar("Libro eliminado correctamente.");
    await Promise.all([cargarLibrosPanel(), cargarEstadisticas()]);
  } catch (err) {
    anunciar(err.message, true);
  }
}

// --- Socios ---

const membersTbody = document.getElementById("members-tbody");

async function cargarSociosPanel() {
  pintarFilaEstado(membersTbody, 4, "Cargando socios…");
  try {
    const data = await peticionApi("/api/socios");
    const socios = Array.isArray(data.socios) ? data.socios : [];
    membersTbody.replaceChildren();

    if (socios.length === 0) {
      pintarFilaEstado(membersTbody, 4, "No hay socios registrados.");
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const socio of socios) {
      const tr = document.createElement("tr");

      const tdCodigo = document.createElement("td");
      tdCodigo.className = "body-md text-muted tabular-nums";
      tdCodigo.textContent = socio.codigo;

      const tdNombre = document.createElement("td");
      tdNombre.className = "label-lg";
      tdNombre.textContent = socio.nombre;

      const tdEscuela = document.createElement("td");
      tdEscuela.className = "body-md";
      tdEscuela.textContent = socio.escuela;

      const tdEmail = document.createElement("td");
      tdEmail.className = "body-md text-muted";
      tdEmail.textContent = socio.email || "—";

      tr.appendChild(tdCodigo);
      tr.appendChild(tdNombre);
      tr.appendChild(tdEscuela);
      tr.appendChild(tdEmail);
      fragment.appendChild(tr);
    }

    membersTbody.appendChild(fragment);
  } catch (err) {
    pintarFilaEstado(membersTbody, 4, "Error al cargar socios: " + err.message);
  }
}

// --- Préstamos ---

const loansTbody = document.getElementById("loans-tbody");

async function cargarPrestamosPanel() {
  pintarFilaEstado(loansTbody, 5, "Cargando préstamos…");
  try {
    const data = await peticionApi(`/api/prestamos?estado=${encodeURIComponent(estadoPanel.filtroPrestamos)}`);
    const prestamos = Array.isArray(data.prestamos) ? data.prestamos : [];
    loansTbody.replaceChildren();

    if (prestamos.length === 0) {
      pintarFilaEstado(loansTbody, 5, "No hay préstamos para este filtro.");
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const prestamo of prestamos) {
      const tr = document.createElement("tr");

      const tdSocio = document.createElement("td");
      tdSocio.className = "body-md";
      tdSocio.textContent = `${prestamo.socio_nombre} (${prestamo.socio_codigo})`;

      const tdLibro = document.createElement("td");
      tdLibro.className = "body-md";
      tdLibro.textContent = `${prestamo.libro_titulo} (${prestamo.libro_codigo})`;

      const tdVenc = document.createElement("td");
      tdVenc.className = "body-md tabular-nums " + (prestamo.estado === "vencido" ? "text-error" : "text-muted");
      tdVenc.textContent = prestamo.fecha_vencimiento;

      const tdEstado = document.createElement("td");
      const chip = document.createElement("span");
      if (prestamo.estado === "vencido") {
        chip.className = "badge badge-error";
        chip.textContent = "Vencido";
      } else if (prestamo.estado === "devuelto") {
        chip.className = "badge badge-neutral";
        chip.textContent = "Devuelto";
      } else {
        chip.className = "badge badge-primary";
        chip.textContent = "Activo";
      }
      tdEstado.appendChild(chip);

      const tdAccion = document.createElement("td");
      tdAccion.className = "text-right";
      if (prestamo.estado === "devuelto") {
        const span = document.createElement("span");
        span.className = "body-sm text-muted";
        span.textContent = prestamo.fecha_devolucion ? `Devuelto (${prestamo.fecha_devolucion})` : "Completado";
        tdAccion.appendChild(span);
      } else {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-sm btn-primary";
        btn.textContent = "Registrar devolución";
        btn.addEventListener("click", () => devolverPrestamo(prestamo.id));
        tdAccion.appendChild(btn);
      }

      tr.appendChild(tdSocio);
      tr.appendChild(tdLibro);
      tr.appendChild(tdVenc);
      tr.appendChild(tdEstado);
      tr.appendChild(tdAccion);
      fragment.appendChild(tr);
    }

    loansTbody.appendChild(fragment);
  } catch (err) {
    pintarFilaEstado(loansTbody, 5, "Error al cargar préstamos: " + err.message);
  }
}

async function devolverPrestamo(prestamoId) {
  try {
    await peticionApi(`/api/prestamos/${prestamoId}/devolver`, { method: "POST" });
    anunciar("Devolución registrada correctamente.");
    await Promise.all([cargarPrestamosPanel(), cargarLibrosPanel(), cargarEstadisticas()]);
  } catch (err) {
    anunciar(err.message, true);
  }
}

async function recargarTodoPanel() {
  await Promise.all([
    cargarEstadisticas(),
    cargarLibrosPanel(),
    cargarSociosPanel(),
    cargarPrestamosPanel()
  ]);
}

// --- Eventos de Login y Logout ---

toggleVisBtn.addEventListener("click", () => {
  const esPassword = pwdInput.type === "password";
  pwdInput.type = esPassword ? "text" : "password";
  visIcon.textContent = esPassword ? "visibility_off" : "visibility";
  toggleVisBtn.setAttribute("aria-label", esPassword ? "Ocultar contraseña" : "Mostrar contraseña");
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  limpiarErrorLogin();

  const password = pwdInput.value;
  if (!password.trim()) {
    mostrarErrorLogin("Contraseña requerida. Ingresa tu clave de bibliotecario.");
    pwdInput.focus();
    return;
  }

  const submitBtn = document.getElementById("login-submit-btn");
  submitBtn.disabled = true;
  try {
    await peticionApi("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password })
    });
    await mostrarVistaPanel();
  } catch (err) {
    mostrarErrorLogin(err.message || "No se pudo iniciar sesión.");
    pwdInput.focus();
  } finally {
    submitBtn.disabled = false;
  }
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await peticionApi("/api/logout", { method: "POST" });
  } catch {
    // Aunque falle, volvemos a la vista de acceso.
  }
  mostrarVistaAcceso();
});

// --- Eventos de Pestañas ---

const tabs = document.querySelectorAll(".tab-btn");
const paneles = {
  libros: document.getElementById("panel-libros"),
  socios: document.getElementById("panel-socios"),
  prestamos: document.getElementById("panel-prestamos")
};

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const objetivo = tab.dataset.tab;
    estadoPanel.tabActiva = objetivo;
    tabs.forEach((t) => {
      t.setAttribute("aria-selected", String(t.dataset.tab === objetivo));
    });
    for (const [clave, panel] of Object.entries(paneles)) {
      panel.classList.toggle("hidden", clave !== objetivo);
    }
  });
});

// --- Eventos de Libros y Portadas ---

document.getElementById("toggle-new-book-btn").addEventListener("click", () => {
  const oculto = bookForm.classList.contains("hidden");
  if (oculto) {
    limpiarFormularioLibro();
    bookForm.classList.remove("hidden");
    document.getElementById("book-codigo").focus();
  } else {
    limpiarFormularioLibro();
    bookForm.classList.add("hidden");
  }
});

document.getElementById("book-cancel-btn").addEventListener("click", () => {
  limpiarFormularioLibro();
  bookForm.classList.add("hidden");
});

bookCoverInput.addEventListener("change", () => {
  const archivo = bookCoverInput.files?.[0];
  dropzoneTitle.textContent = archivo ? archivo.name : "Arrastra la portada aquí";
});

dropzoneEl.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzoneEl.classList.add("is-dragover");
});

dropzoneEl.addEventListener("dragleave", () => {
  dropzoneEl.classList.remove("is-dragover");
});

dropzoneEl.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzoneEl.classList.remove("is-dragover");
  const archivo = e.dataTransfer?.files?.[0];
  if (archivo) {
    const dt = new DataTransfer();
    dt.items.add(archivo);
    bookCoverInput.files = dt.files;
    dropzoneTitle.textContent = archivo.name;
  }
});

bookForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const anioRaw = document.getElementById("book-anio").value.trim();
  const payload = {
    codigo: document.getElementById("book-codigo").value.trim(),
    categoria: document.getElementById("book-categoria").value,
    titulo: document.getElementById("book-titulo").value.trim(),
    autor: document.getElementById("book-autor").value.trim(),
    anio: anioRaw ? Number(anioRaw) : null,
    ejemplares_total: Number(document.getElementById("book-ejemplares").value)
  };

  const submitBtn = document.getElementById("book-submit-btn");
  submitBtn.disabled = true;

  try {
    let resultado;
    if (estadoPanel.libroEditandoId) {
      resultado = await peticionApi(`/api/libros/${estadoPanel.libroEditandoId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    } else {
      resultado = await peticionApi("/api/libros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    }

    const archivoPortada = bookCoverInput.files?.[0];
    if (archivoPortada && resultado?.libro?.id) {
      await subirPortadaLibro(resultado.libro.id, archivoPortada);
    }

    anunciar(estadoPanel.libroEditandoId ? "Libro actualizado." : "Libro registrado.");
    limpiarFormularioLibro();
    bookForm.classList.add("hidden");
    await Promise.all([cargarLibrosPanel(), cargarEstadisticas()]);
  } catch (err) {
    anunciar(err.message, true);
  } finally {
    submitBtn.disabled = false;
  }
});

rowCoverInput.addEventListener("change", async () => {
  const archivo = rowCoverInput.files?.[0];
  const libroId = estadoPanel.libroPortadaPendienteId;
  estadoPanel.libroPortadaPendienteId = null;
  if (!archivo || !libroId) return;

  try {
    await subirPortadaLibro(libroId, archivo);
    anunciar("Portada actualizada correctamente.");
    await cargarLibrosPanel();
  } catch (err) {
    anunciar(err.message, true);
  }
});

// --- Eventos de Socios ---

document.getElementById("member-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    codigo: document.getElementById("member-codigo").value.trim(),
    nombre: document.getElementById("member-nombre").value.trim(),
    escuela: document.getElementById("member-escuela").value.trim(),
    email: document.getElementById("member-email").value.trim() || null
  };

  try {
    await peticionApi("/api/socios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    e.target.reset();
    anunciar("Socio registrado correctamente.");
    await cargarSociosPanel();
  } catch (err) {
    anunciar(err.message, true);
  }
});

// --- Eventos de Préstamos ---

document.getElementById("loan-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    socio_codigo: document.getElementById("loan-socio-codigo").value.trim(),
    libro_codigo: document.getElementById("loan-libro-codigo").value.trim()
  };

  try {
    await peticionApi("/api/prestamos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    e.target.reset();
    anunciar("Préstamo registrado (vence en 7 días).");
    await Promise.all([cargarPrestamosPanel(), cargarLibrosPanel(), cargarEstadisticas()]);
  } catch (err) {
    anunciar(err.message, true);
  }
});

const loanFilterChips = document.querySelectorAll(".loan-filter-chip");
loanFilterChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    estadoPanel.filtroPrestamos = chip.dataset.loanFilter || "activos";
    loanFilterChips.forEach((c) => {
      c.setAttribute("aria-pressed", String(c.dataset.loanFilter === estadoPanel.filtroPrestamos));
    });
    cargarPrestamosPanel();
  });
});

// --- Inicialización según sesión ---

async function iniciar() {
  try {
    const sesion = await peticionApi("/api/sesion");
    if (sesion?.admin) {
      await mostrarVistaPanel();
    } else {
      mostrarVistaAcceso();
    }
  } catch {
    mostrarVistaAcceso();
  }
}

iniciar();
