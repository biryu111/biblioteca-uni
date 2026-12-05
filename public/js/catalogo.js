// Lógica del catálogo público: consulta /api/libros y renderiza tarjetas de forma segura con textContent.

const estado = {
  q: "",
  categoria: "Todas",
  soloDisponibles: false,
  libros: []
};

const gridEl = document.getElementById("books-grid");
const counterEl = document.getElementById("results-counter");
const searchInput = document.getElementById("search-input");
const toggleBtn = document.getElementById("available-toggle");
const categoryChips = document.querySelectorAll(".category-chip");

const seccionesEstado = {
  grid: document.getElementById("state-grid"),
  loading: document.getElementById("state-loading"),
  empty: document.getElementById("state-empty"),
  error: document.getElementById("state-error")
};

let temporizadorBusqueda = null;
let controladorPeticion = null;

/**
 * Muestra exactamente una sección de estado (grid, loading, empty o error).
 */
function mostrarEstado(nombre) {
  for (const [clave, seccion] of Object.entries(seccionesEstado)) {
    seccion.classList.toggle("hidden", clave !== nombre);
  }
}

/**
 * Crea el elemento de portada (imagen real o marcador de posición) sin usar innerHTML.
 */
function crearElementoPortada(libro, iconoGrande) {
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
  icono.className = "material-symbols-outlined " + (iconoGrande ? "icon-xl" : "icon-xl");
  icono.setAttribute("aria-hidden", "true");
  icono.textContent = "auto_stories";

  const texto = document.createElement("span");
  texto.className = "label-sm text-muted";
  texto.textContent = "Sin portada";

  placeholder.appendChild(icono);
  placeholder.appendChild(texto);
  return placeholder;
}

/**
 * Construye una tarjeta de libro accesible usando createElement y textContent.
 */
function crearTarjetaLibro(libro) {
  const disponible = libro.ejemplares_disponibles > 0;

  const card = document.createElement("div");
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");
  card.dataset.bookId = String(libro.id);
  card.className = "book-card";

  const coverBox = document.createElement("div");
  coverBox.className = "cover-box";
  coverBox.appendChild(crearElementoPortada(libro, false));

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

  footer.appendChild(badge);

  card.appendChild(coverBox);
  card.appendChild(header);
  card.appendChild(footer);

  return card;
}

/**
 * Pinta la grilla con los libros recibidos de la API.
 */
function renderizarLibros(libros) {
  gridEl.replaceChildren();

  if (libros.length === 0) {
    counterEl.textContent = "Mostrando 0 libros";
    mostrarEstado("empty");
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const libro of libros) {
    fragment.appendChild(crearTarjetaLibro(libro));
  }
  gridEl.appendChild(fragment);

  const etiqueta = libros.length === 1 ? "libro" : "libros";
  counterEl.textContent = `Mostrando ${libros.length} ${etiqueta}`;
  mostrarEstado("grid");
}

/**
 * Consulta GET /api/libros con los filtros actuales.
 */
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

/**
 * Abre el modal de detalle para un libro seleccionado.
 */
function abrirModal(bookId) {
  const libro = estado.libros.find((b) => String(b.id) === String(bookId));
  if (!libro) return;

  const disponible = libro.ejemplares_disponibles > 0;
  document.getElementById("modal-category").textContent = libro.categoria;
  document.getElementById("modal-title").textContent = libro.titulo;
  document.getElementById("modal-author").textContent = libro.autor;
  document.getElementById("modal-code").textContent = libro.codigo;
  document.getElementById("modal-year").textContent = libro.anio ? String(libro.anio) : "No registrado";

  const badge = document.getElementById("modal-badge");
  badge.className = "badge " + (disponible ? "badge-success" : "badge-error");
  badge.textContent = disponible
    ? `Disponible ${libro.ejemplares_disponibles} de ${libro.ejemplares_total}`
    : "Agotado";

  const coverWrap = document.getElementById("modal-cover-wrap");
  coverWrap.replaceChildren(crearElementoPortada(libro, true));

  document.getElementById("book-modal").classList.remove("hidden");
  document.getElementById("close-modal-btn").focus();
}

function cerrarModal() {
  document.getElementById("book-modal").classList.add("hidden");
}

function actualizarChipsCategoria() {
  categoryChips.forEach((chip) => {
    const activo = chip.dataset.category === estado.categoria;
    chip.setAttribute("aria-pressed", String(activo));
  });
}

// Eventos de búsqueda y filtros
searchInput.addEventListener("input", (e) => {
  estado.q = e.target.value;
  clearTimeout(temporizadorBusqueda);
  temporizadorBusqueda = setTimeout(cargarLibros, 220);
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
  searchInput.value = "";
  toggleBtn.setAttribute("aria-checked", "false");
  actualizarChipsCategoria();
  cargarLibros();
});

document.getElementById("retry-btn").addEventListener("click", cargarLibros);

// Eventos del modal
gridEl.addEventListener("click", (e) => {
  const card = e.target.closest(".book-card");
  if (card) abrirModal(card.dataset.bookId);
});

gridEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    const card = e.target.closest(".book-card");
    if (card) {
      e.preventDefault();
      abrirModal(card.dataset.bookId);
    }
  }
});

document.getElementById("close-modal-btn").addEventListener("click", cerrarModal);
document.getElementById("modal-done-btn").addEventListener("click", cerrarModal);
document.getElementById("book-modal").addEventListener("click", (e) => {
  if (e.target.id === "book-modal") cerrarModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") cerrarModal();
});

// Carga inicial desde la API
cargarLibros();
