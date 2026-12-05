// Lógica del catálogo público: sesión de lector, estadísticas, búsqueda, ordenamiento, solicitud de préstamo y modal con foco atrapado.

const estado = {
  q: "",
  categoria: "Todas",
  soloDisponibles: false,
  orden: "titulo",
  libros: [],
  lector: null,
  libroModalActual: null
};

const gridEl = document.getElementById("books-grid");
const counterEl = document.getElementById("results-counter");
const searchInput = document.getElementById("search-input");
const sortSelect = document.getElementById("sort-select");
const toggleBtn = document.getElementById("available-toggle");
const categoryChips = document.querySelectorAll(".category-chip");
const modalEl = document.getElementById("book-modal");
const toastContainerEl = document.getElementById("toast-container");

const guestActionsEl = document.getElementById("reader-guest-actions");
const userActionsEl = document.getElementById("reader-user-actions");
const readerNameEl = document.getElementById("reader-name");

const seccionesEstado = {
  grid: document.getElementById("state-grid"),
  loading: document.getElementById("state-loading"),
  empty: document.getElementById("state-empty"),
  error: document.getElementById("state-error")
};

let temporizadorBusqueda = null;
let controladorPeticion = null;
let ultimoFocoAntesModal = null;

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

  const cerrar = document.createElement("button");
  cerrar.type = "button";
  cerrar.className = "toast-close";
  cerrar.setAttribute("aria-label", "Cerrar aviso");
  const ic = document.createElement("span");
  ic.className = "material-symbols-outlined icon-sm";
  ic.setAttribute("aria-hidden", "true");
  ic.textContent = "close";
  cerrar.appendChild(ic);
  cerrar.addEventListener("click", () => toast.remove());

  toast.appendChild(contenido);
  toast.appendChild(cerrar);
  toastContainerEl.appendChild(toast);
  setTimeout(() => toast.remove(), 4500);
}

/**
 * Consulta GET /api/cuenta para saber si hay sesión de lector activa.
 */
async function cargarSesionLector() {
  try {
    const resp = await fetch("/api/cuenta");
    if (!resp.ok) {
      estado.lector = null;
      guestActionsEl.classList.remove("hidden");
      userActionsEl.classList.add("hidden");
      return;
    }
    const data = await resp.json();
    estado.lector = data.socio || null;
    if (estado.lector) {
      readerNameEl.textContent = estado.lector.nombre;
      guestActionsEl.classList.add("hidden");
      userActionsEl.classList.remove("hidden");
    } else {
      guestActionsEl.classList.remove("hidden");
      userActionsEl.classList.add("hidden");
    }
  } catch {
    estado.lector = null;
    guestActionsEl.classList.remove("hidden");
    userActionsEl.classList.add("hidden");
  }
}

/**
 * Solicita el préstamo de un libro o redirige a cuenta.html si no hay sesión.
 */
async function solicitarPrestamo(libro, boton) {
  if (!libro || libro.ejemplares_disponibles <= 0) return;
  if (!estado.lector) {
    window.location.href = "/cuenta.html?aviso=solicitar";
    return;
  }

  if (boton) boton.disabled = true;
  try {
    const resp = await fetch("/api/solicitudes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ libro_id: libro.id })
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      throw new Error(data?.error || `Error HTTP ${resp.status}`);
    }
    mostrarToast(`Solicitud enviada para "${libro.titulo}". Recoge tu libro tras la aprobación.`);
  } catch (err) {
    mostrarToast(err.message, true);
  } finally {
    if (boton) boton.disabled = libro.ejemplares_disponibles <= 0;
  }
}

function mostrarEstado(nombre) {
  for (const [clave, seccion] of Object.entries(seccionesEstado)) {
    seccion.classList.toggle("hidden", clave !== nombre);
  }
}

async function cargarEstadisticasCatalogo() {
  try {
    const resp = await fetch("/api/estadisticas");
    if (!resp.ok) return;
    const data = await resp.json();
    document.getElementById("cat-stat-libros").textContent = String(data.libros ?? 0);
    document.getElementById("cat-stat-disponibles").textContent = String(data.ejemplares_disponibles ?? 0);
    document.getElementById("cat-stat-activos").textContent = String(data.prestamos_activos ?? 0);
  } catch {
    // Mantiene el guion si falla la consulta de estadísticas.
  }
}

function crearElementoPortada(libro) {
  if (libro.portada_url) {
    const img = document.createElement("img");
    img.src = libro.portada_url;
    img.alt = "Portada de " + libro.titulo;
    img.className = "cover-img";
    return img;
  }

  const placeholder = document.createElement("div");
  placeholder.className = "cover-placeholder";

  const icono = document.createElement("span");
  icono.className = "material-symbols-outlined icon-xl";
  icono.setAttribute("aria-hidden", "true");
  icono.textContent = "auto_stories";

  const texto = document.createElement("span");
  texto.className = "label-sm text-muted";
  texto.textContent = "Sin portada";

  placeholder.appendChild(icono);
  placeholder.appendChild(texto);
  return placeholder;
}

function crearTarjetaLibro(libro) {
  const disponible = libro.ejemplares_disponibles > 0;

  const card = document.createElement("div");
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");
  card.dataset.bookId = String(libro.id);
  card.className = "book-card";

  const coverBox = document.createElement("div");
  coverBox.className = "cover-box";
  coverBox.appendChild(crearElementoPortada(libro));

  const header = document.createElement("header");
  const meta = document.createElement("div");
  meta.className = "book-card-meta";

  const catSpan = document.createElement("span");
  catSpan.className = "label-sm text-primary";
  catSpan.textContent = libro.categoria;

  const codeSpan = document.createElement("span");
  codeSpan.className = "label-sm text-muted tabular-nums";
  codeSpan.textContent = libro.codigo;

  meta.appendChild(catSpan);
  meta.appendChild(codeSpan);

  const titleEl = document.createElement("h3");
  titleEl.className = "title-lg book-card-title";
  titleEl.textContent = libro.titulo;

  const authorEl = document.createElement("p");
  authorEl.className = "body-sm text-muted";
  authorEl.textContent = libro.autor;

  header.appendChild(meta);
  header.appendChild(titleEl);
  header.appendChild(authorEl);

  const footer = document.createElement("div");
  footer.className = "book-card-footer";

  const badge = document.createElement("span");
  badge.className = "badge " + (disponible ? "badge-success" : "badge-error");
  badge.textContent = disponible
    ? `Disponible ${libro.ejemplares_disponibles} de ${libro.ejemplares_total}`
    : "Agotado";

  const reqBtn = document.createElement("button");
  reqBtn.type = "button";
  reqBtn.className = "btn btn-sm " + (disponible ? "btn-accent" : "btn-subtle");
  if (disponible) {
    reqBtn.textContent = "Solicitar préstamo";
  } else {
    reqBtn.disabled = true;
    reqBtn.textContent = "Sin ejemplares disponibles";
  }
  reqBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    solicitarPrestamo(libro, reqBtn);
  });

  footer.appendChild(badge);
  footer.appendChild(reqBtn);

  card.appendChild(coverBox);
  card.appendChild(header);
  card.appendChild(footer);

  return card;
}

function obtenerLibrosOrdenados(libros) {
  const copia = [...libros];
  const criterio = estado.orden;

  copia.sort((a, b) => {
    if (criterio === "autor") {
      return String(a.autor || "").localeCompare(String(b.autor || ""), "es", { sensitivity: "base" });
    }
    if (criterio === "anio") {
      return (Number(b.anio) || 0) - (Number(a.anio) || 0);
    }
    if (criterio === "disponibilidad") {
      const diff = (Number(b.ejemplares_disponibles) || 0) - (Number(a.ejemplares_disponibles) || 0);
      if (diff !== 0) return diff;
    }
    return String(a.titulo || "").localeCompare(String(b.titulo || ""), "es", { sensitivity: "base" });
  });

  return copia;
}

function renderizarLibros(libros) {
  gridEl.replaceChildren();
  const ordenados = obtenerLibrosOrdenados(libros);

  if (ordenados.length === 0) {
    counterEl.textContent = "Mostrando 0 libros";
    mostrarEstado("empty");
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const libro of ordenados) {
    fragment.appendChild(crearTarjetaLibro(libro));
  }
  gridEl.appendChild(fragment);

  const etiqueta = ordenados.length === 1 ? "libro" : "libros";
  counterEl.textContent = `Mostrando ${ordenados.length} ${etiqueta}`;
  mostrarEstado("grid");
}

async function cargarLibros() {
  if (controladorPeticion) {
    controladorPeticion.abort();
  }
  controladorPeticion = new AbortController();

  mostrarEstado("loading");
  counterEl.textContent = "Cargando catálogo…";

  const params = new URLSearchParams();
  if (estado.q.trim()) {
    params.set("q", estado.q.trim());
  }
  if (estado.categoria && estado.categoria !== "Todas") {
    params.set("categoria", estado.categoria);
  }
  if (estado.soloDisponibles) {
    params.set("disponibles", "1");
  }

  const query = params.toString();
  const url = query ? `/api/libros?${query}` : "/api/libros";

  try {
    const resp = await fetch(url, { signal: controladorPeticion.signal });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = await resp.json();
    estado.libros = Array.isArray(data.libros) ? data.libros : [];
    renderizarLibros(estado.libros);
  } catch (err) {
    if (err.name === "AbortError") return;
    counterEl.textContent = "No se pudo consultar el catálogo";
    mostrarEstado("error");
  }
}

function abrirModal(bookId, disparador) {
  const libro = estado.libros.find((b) => String(b.id) === String(bookId));
  if (!libro) return;

  estado.libroModalActual = libro;
  ultimoFocoAntesModal = disparador || document.activeElement;

  const disponible = libro.ejemplares_disponibles > 0;
  document.getElementById("modal-category").textContent = libro.categoria;
  document.getElementById("modal-title").textContent = libro.titulo;
  document.getElementById("modal-author").textContent = libro.autor;
  document.getElementById("modal-code").textContent = libro.codigo;
  document.getElementById("modal-year").textContent = libro.anio ? String(libro.anio) : "No registrado";
  document.getElementById("modal-total").textContent = String(libro.ejemplares_total);
  document.getElementById("modal-disponibles").textContent = String(libro.ejemplares_disponibles);

  const badge = document.getElementById("modal-badge");
  badge.className = "badge " + (disponible ? "badge-success" : "badge-error");
  badge.textContent = disponible
    ? `Disponible ${libro.ejemplares_disponibles} de ${libro.ejemplares_total}`
    : "Agotado";

  const modalReqBtn = document.getElementById("modal-request-btn");
  if (disponible) {
    modalReqBtn.disabled = false;
    modalReqBtn.textContent = "Solicitar préstamo";
    modalReqBtn.className = "btn btn-accent";
  } else {
    modalReqBtn.disabled = true;
    modalReqBtn.textContent = "Sin ejemplares disponibles";
    modalReqBtn.className = "btn btn-subtle";
  }

  const coverWrap = document.getElementById("modal-cover-wrap");
  coverWrap.replaceChildren(crearElementoPortada(libro));

  modalEl.classList.remove("hidden");
  document.getElementById("close-modal-btn").focus();
}

function cerrarModal() {
  if (modalEl.classList.contains("hidden")) return;
  modalEl.classList.add("hidden");
  estado.libroModalActual = null;
  if (ultimoFocoAntesModal && typeof ultimoFocoAntesModal.focus === "function") {
    ultimoFocoAntesModal.focus();
  }
  ultimoFocoAntesModal = null;
}

function manejarFocoModal(e) {
  if (modalEl.classList.contains("hidden")) return;
  if (e.key === "Escape") {
    cerrarModal();
    return;
  }
  if (e.key !== "Tab") return;

  const enfocables = Array.from(
    modalEl.querySelectorAll("button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])")
  );
  if (enfocables.length === 0) return;

  const primero = enfocables[0];
  const ultimo = enfocables[enfocables.length - 1];

  if (e.shiftKey && document.activeElement === primero) {
    e.preventDefault();
    ultimo.focus();
  } else if (!e.shiftKey && document.activeElement === ultimo) {
    e.preventDefault();
    primero.focus();
  }
}

function actualizarChipsCategoria() {
  categoryChips.forEach((chip) => {
    const activo = chip.dataset.category === estado.categoria;
    chip.setAttribute("aria-pressed", String(activo));
  });
}

// Eventos de sesión lector en encabezado
document.getElementById("reader-logout-btn").addEventListener("click", async () => {
  try {
    await fetch("/api/cuenta/logout", { method: "POST" });
  } catch {
    // Ignora error de red al cerrar sesión.
  }
  await cargarSesionLector();
  mostrarToast("Sesión cerrada.");
});

// Eventos de búsqueda, filtros y ordenamiento
searchInput.addEventListener("input", (e) => {
  estado.q = e.target.value;
  clearTimeout(temporizadorBusqueda);
  temporizadorBusqueda = setTimeout(cargarLibros, 220);
});

sortSelect.addEventListener("change", (e) => {
  estado.orden = e.target.value;
  renderizarLibros(estado.libros);
});

categoryChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    estado.categoria = chip.dataset.category || "Todas";
    actualizarChipsCategoria();
    cargarLibros();
  });
});

toggleBtn.addEventListener("click", () => {
  estado.soloDisponibles = !estado.soloDisponibles;
  toggleBtn.setAttribute("aria-checked", String(estado.soloDisponibles));
  cargarLibros();
});

document.getElementById("reset-filters-btn").addEventListener("click", () => {
  estado.q = "";
  estado.categoria = "Todas";
  estado.soloDisponibles = false;
  estado.orden = "titulo";
  searchInput.value = "";
  sortSelect.value = "titulo";
  toggleBtn.setAttribute("aria-checked", "false");
  actualizarChipsCategoria();
  cargarLibros();
});

document.getElementById("retry-btn").addEventListener("click", cargarLibros);

// Eventos del modal
gridEl.addEventListener("click", (e) => {
  if (e.target.closest("button")) return;
  const card = e.target.closest(".book-card");
  if (card) abrirModal(card.dataset.bookId, card);
});

gridEl.addEventListener("keydown", (e) => {
  if (e.target.closest("button")) return;
  if (e.key === "Enter" || e.key === " ") {
    const card = e.target.closest(".book-card");
    if (card) {
      e.preventDefault();
      abrirModal(card.dataset.bookId, card);
    }
  }
});

document.getElementById("modal-request-btn").addEventListener("click", (e) => {
  if (estado.libroModalActual) {
    solicitarPrestamo(estado.libroModalActual, e.currentTarget);
  }
});
document.getElementById("close-modal-btn").addEventListener("click", cerrarModal);
document.getElementById("modal-done-btn").addEventListener("click", cerrarModal);
modalEl.addEventListener("click", (e) => {
  if (e.target.id === "book-modal") cerrarModal();
});
document.addEventListener("keydown", manejarFocoModal);

// Carga inicial desde la API
cargarSesionLector();
cargarEstadisticasCatalogo();
cargarLibros();
