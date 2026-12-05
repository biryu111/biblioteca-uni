// Lógica del acceso y panel de bibliotecario: sesión, estadísticas, libros, portadas R2, socios, préstamos, solicitudes, filtro y CSV.

const sessionLoadingEl = document.getElementById("session-loading");
const authViewEl = document.getElementById("auth-view");
const panelViewEl = document.getElementById("panel-view");
const liveEl = document.getElementById("panel-live");
const toastContainerEl = document.getElementById("toast-container");
const panelSearchInput = document.getElementById("panel-search-input");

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
  filtroSolicitudes: "pendiente",
  busquedaTabla: "",
  libroEditandoId: null,
  libroPortadaPendienteId: null,
  libros: [],
  socios: [],
  prestamos: [],
  solicitudes: []
};

function mostrarToast(mensaje, esError = false) {
  if (!toastContainerEl) return;

  const toast = document.createElement("div");
  toast.className = "toast " + (esError ? "toast-error" : "toast-success");
  toast.setAttribute("role", esError ? "alert" : "status");

  const contenido = document.createElement("div");
  contenido.className = "toast-content";

  const icono = document.createElement("span");
  icono.className = "material-symbols-outlined icon-sm " + (esError ? "text-error" : "text-success");
  icono.setAttribute("aria-hidden", "true");
  icono.textContent = esError ? "error" : "check_circle";

  const texto = document.createElement("span");
  texto.textContent = mensaje;

  contenido.appendChild(icono);
  contenido.appendChild(texto);

  const btnCerrar = document.createElement("button");
  btnCerrar.type = "button";
  btnCerrar.className = "toast-close";
  btnCerrar.setAttribute("aria-label", "Cerrar aviso");
  const iconoCerrar = document.createElement("span");
  iconoCerrar.className = "material-symbols-outlined icon-sm";
  iconoCerrar.setAttribute("aria-hidden", "true");
  iconoCerrar.textContent = "close";
  btnCerrar.appendChild(iconoCerrar);
  btnCerrar.addEventListener("click", () => toast.remove());

  toast.appendChild(contenido);
  toast.appendChild(btnCerrar);
  toastContainerEl.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 4200);
}

function anunciar(mensaje, esError = false) {
  liveEl.textContent = mensaje;
  liveEl.className = "live-banner " + (esError ? "is-error" : "is-success");
  mostrarToast(mensaje, esError);
}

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

function renderizarTablaLibros() {
  const q = estadoPanel.busquedaTabla.trim().toLowerCase();
  const filtrados = estadoPanel.libros.filter((l) => {
    if (!q) return true;
    return (
      String(l.codigo || "").toLowerCase().includes(q) ||
      String(l.titulo || "").toLowerCase().includes(q) ||
      String(l.autor || "").toLowerCase().includes(q) ||
      String(l.categoria || "").toLowerCase().includes(q)
    );
  });

  booksTbody.replaceChildren();
  if (filtrados.length === 0) {
    pintarFilaEstado(
      booksTbody,
      6,
      q ? "Ningún libro coincide con el filtro." : "No hay libros registrados."
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const libro of filtrados) {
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
}

async function cargarLibrosPanel() {
  pintarFilaEstado(booksTbody, 6, "Cargando libros…");
  try {
    const data = await peticionApi("/api/libros");
    estadoPanel.libros = Array.isArray(data.libros) ? data.libros : [];
    renderizarTablaLibros();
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

async function actualizarSocio(socioId, payload) {
  try {
    await peticionApi(`/api/socios/${socioId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    anunciar("Datos del socio actualizados.");
    await cargarSociosPanel();
  } catch (err) {
    anunciar(err.message, true);
  }
}

function renderizarTablaSocios() {
  const q = estadoPanel.busquedaTabla.trim().toLowerCase();
  const filtrados = estadoPanel.socios.filter((s) => {
    if (!q) return true;
    return (
      String(s.codigo || "").toLowerCase().includes(q) ||
      String(s.nombre || "").toLowerCase().includes(q) ||
      String(s.escuela || "").toLowerCase().includes(q) ||
      String(s.email || "").toLowerCase().includes(q)
    );
  });

  membersTbody.replaceChildren();
  if (filtrados.length === 0) {
    pintarFilaEstado(
      membersTbody,
      7,
      q ? "Ningún socio coincide con el filtro." : "No hay socios registrados."
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const socio of filtrados) {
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

    const tdLimite = document.createElement("td");
    const editWrap = document.createElement("div");
    editWrap.className = "inline-edit-group";

    const inputLimite = document.createElement("input");
    inputLimite.type = "number";
    inputLimite.min = "1";
    inputLimite.max = "10";
    inputLimite.value = String(socio.limite_prestamos ?? 3);
    inputLimite.className = "input input-mini tabular-nums";
    inputLimite.setAttribute("aria-label", `Límite de préstamos para ${socio.nombre}`);

    const btnGuardarLimite = document.createElement("button");
    btnGuardarLimite.type = "button";
    btnGuardarLimite.className = "btn btn-sm btn-subtle-primary";
    btnGuardarLimite.textContent = "Guardar";
    btnGuardarLimite.addEventListener("click", () => {
      actualizarSocio(socio.id, { limite_prestamos: Number(inputLimite.value) });
    });

    editWrap.appendChild(inputLimite);
    editWrap.appendChild(btnGuardarLimite);
    tdLimite.appendChild(editWrap);

    const tdEstado = document.createElement("td");
    const badgeEstado = document.createElement("span");
    const activo = socio.activo === 1;
    badgeEstado.className = "badge " + (activo ? "badge-success" : "badge-error");
    badgeEstado.textContent = activo ? "Activo" : "Inactivo";
    tdEstado.appendChild(badgeEstado);

    const tdAcciones = document.createElement("td");
    tdAcciones.className = "text-right";
    const btnToggleActivo = document.createElement("button");
    btnToggleActivo.type = "button";
    btnToggleActivo.className = "btn btn-sm " + (activo ? "btn-danger" : "btn-primary");
    btnToggleActivo.textContent = activo ? "Desactivar" : "Activar";
    btnToggleActivo.addEventListener("click", () => {
      actualizarSocio(socio.id, { activo: activo ? 0 : 1 });
    });
    tdAcciones.appendChild(btnToggleActivo);

    tr.appendChild(tdCodigo);
    tr.appendChild(tdNombre);
    tr.appendChild(tdEscuela);
    tr.appendChild(tdEmail);
    tr.appendChild(tdLimite);
    tr.appendChild(tdEstado);
    tr.appendChild(tdAcciones);
    fragment.appendChild(tr);
  }

  membersTbody.appendChild(fragment);
}

async function cargarSociosPanel() {
  pintarFilaEstado(membersTbody, 7, "Cargando socios…");
  try {
    const data = await peticionApi("/api/socios");
    estadoPanel.socios = Array.isArray(data.socios) ? data.socios : [];
    renderizarTablaSocios();
  } catch (err) {
    pintarFilaEstado(membersTbody, 7, "Error al cargar socios: " + err.message);
  }
}

// --- Préstamos ---

const loansTbody = document.getElementById("loans-tbody");

function renderizarTablaPrestamos() {
  const q = estadoPanel.busquedaTabla.trim().toLowerCase();
  const filtrados = estadoPanel.prestamos.filter((p) => {
    if (!q) return true;
    return (
      String(p.socio_codigo || "").toLowerCase().includes(q) ||
      String(p.socio_nombre || "").toLowerCase().includes(q) ||
      String(p.libro_codigo || "").toLowerCase().includes(q) ||
      String(p.libro_titulo || "").toLowerCase().includes(q) ||
      String(p.estado || "").toLowerCase().includes(q)
    );
  });

  loansTbody.replaceChildren();
  if (filtrados.length === 0) {
    pintarFilaEstado(
      loansTbody,
      5,
      q ? "Ningún préstamo coincide con el filtro." : "No hay préstamos para este filtro."
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const prestamo of filtrados) {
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
}

async function cargarPrestamosPanel() {
  pintarFilaEstado(loansTbody, 5, "Cargando préstamos…");
  try {
    const data = await peticionApi(`/api/prestamos?estado=${encodeURIComponent(estadoPanel.filtroPrestamos)}`);
    estadoPanel.prestamos = Array.isArray(data.prestamos) ? data.prestamos : [];
    renderizarTablaPrestamos();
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

// --- Solicitudes ---

const requestsTbody = document.getElementById("requests-tbody");

function renderizarTablaSolicitudes() {
  const q = estadoPanel.busquedaTabla.trim().toLowerCase();
  const filtradas = estadoPanel.solicitudes.filter((sol) => {
    if (!q) return true;
    return (
      String(sol.socio_codigo || "").toLowerCase().includes(q) ||
      String(sol.socio_nombre || "").toLowerCase().includes(q) ||
      String(sol.libro_codigo || "").toLowerCase().includes(q) ||
      String(sol.libro_titulo || "").toLowerCase().includes(q) ||
      String(sol.estado || "").toLowerCase().includes(q)
    );
  });

  requestsTbody.replaceChildren();
  if (filtradas.length === 0) {
    pintarFilaEstado(
      requestsTbody,
      5,
      q ? "Ninguna solicitud coincide con el filtro." : "No hay solicitudes para este filtro."
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const sol of filtradas) {
    const tr = document.createElement("tr");

    const tdSocio = document.createElement("td");
    tdSocio.className = "body-md";
    tdSocio.textContent = `${sol.socio_nombre} (${sol.socio_codigo})`;

    const tdLibro = document.createElement("td");
    tdLibro.className = "body-md";
    tdLibro.textContent = `${sol.libro_titulo} (${sol.libro_codigo})`;

    const tdFecha = document.createElement("td");
    tdFecha.className = "body-md text-muted tabular-nums";
    tdFecha.textContent = sol.creado_en;

    const tdEstado = document.createElement("td");
    const chip = document.createElement("span");
    if (sol.estado === "aprobada") {
      chip.className = "badge badge-success";
      chip.textContent = "Aprobada";
    } else if (sol.estado === "rechazada") {
      chip.className = "badge badge-error";
      chip.textContent = "Rechazada";
    } else if (sol.estado === "cancelada") {
      chip.className = "badge badge-neutral";
      chip.textContent = "Cancelada";
    } else {
      chip.className = "badge badge-primary";
      chip.textContent = "Pendiente";
    }
    tdEstado.appendChild(chip);

    const tdAcciones = document.createElement("td");
    tdAcciones.className = "text-right";
    if (sol.estado === "pendiente") {
      const wrap = document.createElement("div");
      wrap.className = "row-actions";

      const btnAprobar = document.createElement("button");
      btnAprobar.type = "button";
      btnAprobar.className = "btn btn-sm btn-primary";
      btnAprobar.textContent = "Aprobar";
      btnAprobar.addEventListener("click", () => aprobarSolicitud(sol.id));

      const btnRechazar = document.createElement("button");
      btnRechazar.type = "button";
      btnRechazar.className = "btn btn-sm btn-danger";
      btnRechazar.textContent = "Rechazar";
      btnRechazar.addEventListener("click", () => rechazarSolicitud(sol.id));

      wrap.appendChild(btnAprobar);
      wrap.appendChild(btnRechazar);
      tdAcciones.appendChild(wrap);
    } else {
      const span = document.createElement("span");
      span.className = "body-sm text-muted";
      span.textContent = sol.resuelto_en || "Resuelta";
      tdAcciones.appendChild(span);
    }

    tr.appendChild(tdSocio);
    tr.appendChild(tdLibro);
    tr.appendChild(tdFecha);
    tr.appendChild(tdEstado);
    tr.appendChild(tdAcciones);
    fragment.appendChild(tr);
  }

  requestsTbody.appendChild(fragment);
}

async function cargarSolicitudesPanel() {
  pintarFilaEstado(requestsTbody, 5, "Cargando solicitudes…");
  try {
    const data = await peticionApi(`/api/solicitudes?estado=${encodeURIComponent(estadoPanel.filtroSolicitudes)}`);
    estadoPanel.solicitudes = Array.isArray(data.solicitudes) ? data.solicitudes : [];
    renderizarTablaSolicitudes();
  } catch (err) {
    pintarFilaEstado(requestsTbody, 5, "Error al cargar solicitudes: " + err.message);
  }
}

async function aprobarSolicitud(id) {
  try {
    await peticionApi(`/api/solicitudes/${id}/aprobar`, { method: "POST" });
    anunciar("Solicitud aprobada y préstamo registrado.");
    await recargarTodoPanel();
  } catch (err) {
    anunciar(err.message, true);
  }
}

async function rechazarSolicitud(id) {
  try {
    await peticionApi(`/api/solicitudes/${id}/rechazar`, { method: "POST" });
    anunciar("Solicitud rechazada.");
    await cargarSolicitudesPanel();
  } catch (err) {
    anunciar(err.message, true);
  }
}

function escaparCsv(valor) {
  const texto = valor === null || valor === undefined ? "" : String(valor);
  if (/[",\n\r]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

async function exportarPrestamosCsv() {
  const btn = document.getElementById("export-loans-csv-btn");
  btn.disabled = true;
  try {
    const data = await peticionApi("/api/prestamos?estado=todos");
    const filas = Array.isArray(data.prestamos) ? data.prestamos : [];
    const cabeceras = [
      "ID",
      "Socio código",
      "Socio nombre",
      "Libro código",
      "Libro título",
      "Fecha préstamo",
      "Fecha vencimiento",
      "Fecha devolución",
      "Estado"
    ];

    const lineas = [cabeceras.map(escaparCsv).join(",")];
    for (const p of filas) {
      lineas.push(
        [
          p.id,
          p.socio_codigo,
          p.socio_nombre,
          p.libro_codigo,
          p.libro_titulo,
          p.fecha_prestamo,
          p.fecha_vencimiento,
          p.fecha_devolucion || "",
          p.estado
        ]
          .map(escaparCsv)
          .join(",")
      );
    }

    const blob = new Blob(["\uFEFF" + lineas.join("\r\n")], {
      type: "text/csv;charset=utf-8;"
    });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "prestamos-biblioteca.csv";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    URL.revokeObjectURL(url);

    anunciar(`CSV exportado (${filas.length} registros).`);
  } catch (err) {
    anunciar("No se pudo exportar el CSV: " + err.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function recargarTodoPanel() {
  await Promise.all([
    cargarEstadisticas(),
    cargarLibrosPanel(),
    cargarSociosPanel(),
    cargarPrestamosPanel(),
    cargarSolicitudesPanel()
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

// --- Eventos de Pestañas y Buscador de tablas ---

const tabs = document.querySelectorAll(".tab-btn");
const paneles = {
  libros: document.getElementById("panel-libros"),
  socios: document.getElementById("panel-socios"),
  prestamos: document.getElementById("panel-prestamos"),
  solicitudes: document.getElementById("panel-solicitudes")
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

panelSearchInput.addEventListener("input", (e) => {
  estadoPanel.busquedaTabla = e.target.value;
  renderizarTablaLibros();
  renderizarTablaSocios();
  renderizarTablaPrestamos();
  renderizarTablaSolicitudes();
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

document.getElementById("export-loans-csv-btn").addEventListener("click", exportarPrestamosCsv);

// --- Eventos de Solicitudes ---

const requestFilterChips = document.querySelectorAll(".request-filter-chip");
requestFilterChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    estadoPanel.filtroSolicitudes = chip.dataset.requestFilter || "pendiente";
    requestFilterChips.forEach((c) => {
      c.setAttribute("aria-pressed", String(c.dataset.requestFilter === estadoPanel.filtroSolicitudes));
    });
    cargarSolicitudesPanel();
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
