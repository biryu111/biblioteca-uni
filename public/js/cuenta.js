// Lógica de cuenta de lector: ingreso, registro, cupo, préstamos activos y cancelación de solicitudes.

const loadingEl = document.getElementById("cuenta-loading");
const errorEl = document.getElementById("cuenta-error");
const authEl = document.getElementById("cuenta-auth");
const panelEl = document.getElementById("cuenta-panel");

const authMsgEl = document.getElementById("cuenta-auth-msg");
const authIconEl = document.getElementById("cuenta-auth-icon");
const authTextEl = document.getElementById("cuenta-auth-text");
const liveEl = document.getElementById("cuenta-live");
const toastContainerEl = document.getElementById("toast-container");

function mostrarVista(nombre) {
  loadingEl.classList.toggle("hidden", nombre !== "loading");
  errorEl.classList.toggle("hidden", nombre !== "error");
  authEl.classList.toggle("hidden", nombre !== "auth");
  panelEl.classList.toggle("hidden", nombre !== "panel");
}

function mostrarMensajeAuth(mensaje, esError = true) {
  authMsgEl.className = "error-region " + (esError ? "text-error" : "text-primary");
  authIconEl.textContent = esError ? "error" : "info";
  authIconEl.classList.toggle("hidden", !mensaje);
  authTextEl.textContent = mensaje || "";
}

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
  setTimeout(() => toast.remove(), 4200);
}

function anunciar(mensaje, esError = false) {
  liveEl.textContent = mensaje;
  liveEl.className = "live-banner " + (esError ? "is-error" : "is-success");
  mostrarToast(mensaje, esError);
}

function pintarFilaVacia(tbody, cols, mensaje) {
  tbody.replaceChildren();
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = cols;
  td.className = "body-md text-muted";
  td.textContent = mensaje;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

function crearBadgeEstado(estado) {
  const span = document.createElement("span");
  if (estado === "vencido" || estado === "rechazada") {
    span.className = "badge badge-error";
  } else if (estado === "aprobada") {
    span.className = "badge badge-success";
  } else if (estado === "cancelada") {
    span.className = "badge badge-neutral";
  } else {
    span.className = "badge badge-primary";
  }
  const etiquetas = {
    activo: "Activo",
    vencido: "Vencido",
    pendiente: "Pendiente",
    aprobada: "Aprobada",
    rechazada: "Rechazada",
    cancelada: "Cancelada"
  };
  span.textContent = etiquetas[estado] || estado;
  return span;
}

function renderizarCuenta(data) {
  const socio = data.socio || {};
  const prestamos = Array.isArray(data.prestamos_activos) ? data.prestamos_activos : [];
  const solicitudes = Array.isArray(data.solicitudes) ? data.solicitudes : [];
  const pendientes = solicitudes.filter((s) => s.estado === "pendiente").length;
  const limite = Number(data.limite_prestamos ?? socio.limite_prestamos ?? 3);
  const enUso = prestamos.length + pendientes;

  document.getElementById("cuenta-subtitulo").textContent = `${socio.nombre || ""} (${socio.codigo || ""})`;
  document.getElementById("cuenta-cupo").textContent =
    `Tienes ${enUso} de ${limite} préstamos y solicitudes en uso`;

  const estadoBadge = document.getElementById("cuenta-estado-badge");
  const activo = socio.activo === 1;
  estadoBadge.className = "badge " + (activo ? "badge-success" : "badge-error");
  estadoBadge.textContent = activo ? "Cuenta activa" : "Cuenta inactiva";

  document.getElementById("socio-codigo").textContent = socio.codigo || "—";
  document.getElementById("socio-nombre").textContent = socio.nombre || "—";
  document.getElementById("socio-escuela").textContent = socio.escuela || "—";
  document.getElementById("socio-email").textContent = socio.email || "—";
  document.getElementById("socio-limite").textContent = `${limite} máximo`;

  // Préstamos activos
  const pTbody = document.getElementById("cuenta-prestamos-tbody");
  pTbody.replaceChildren();
  if (prestamos.length === 0) {
    pintarFilaVacia(pTbody, 3, "No tienes préstamos activos en este momento.");
  } else {
    const frag = document.createDocumentFragment();
    for (const p of prestamos) {
      const tr = document.createElement("tr");
      const tdLibro = document.createElement("td");
      tdLibro.className = "body-md";
      tdLibro.textContent = `${p.libro_titulo} (${p.libro_codigo})`;

      const tdVenc = document.createElement("td");
      tdVenc.className = "body-md tabular-nums " + (p.estado === "vencido" ? "text-error" : "text-muted");
      tdVenc.textContent = p.fecha_vencimiento;

      const tdEst = document.createElement("td");
      tdEst.appendChild(crearBadgeEstado(p.estado));

      tr.appendChild(tdLibro);
      tr.appendChild(tdVenc);
      tr.appendChild(tdEst);
      frag.appendChild(tr);
    }
    pTbody.appendChild(frag);
  }

  // Solicitudes
  const sTbody = document.getElementById("cuenta-solicitudes-tbody");
  sTbody.replaceChildren();
  if (solicitudes.length === 0) {
    pintarFilaVacia(sTbody, 4, "Aún no has realizado solicitudes de préstamo.");
  } else {
    const frag = document.createDocumentFragment();
    for (const sol of solicitudes) {
      const tr = document.createElement("tr");
      const tdLibro = document.createElement("td");
      tdLibro.className = "body-md";
      tdLibro.textContent = `${sol.libro_titulo} (${sol.libro_codigo})`;

      const tdFecha = document.createElement("td");
      tdFecha.className = "body-md text-muted tabular-nums";
      tdFecha.textContent = sol.creado_en;

      const tdEst = document.createElement("td");
      tdEst.appendChild(crearBadgeEstado(sol.estado));

      const tdAcc = document.createElement("td");
      tdAcc.className = "text-right";
      if (sol.estado === "pendiente") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-sm btn-danger";
        btn.textContent = "Cancelar";
        btn.addEventListener("click", () => cancelarSolicitud(sol.id));
        tdAcc.appendChild(btn);
      } else {
        const span = document.createElement("span");
        span.className = "body-sm text-muted";
        span.textContent = sol.resuelto_en || "—";
        tdAcc.appendChild(span);
      }

      tr.appendChild(tdLibro);
      tr.appendChild(tdFecha);
      tr.appendChild(tdEst);
      tr.appendChild(tdAcc);
      frag.appendChild(tr);
    }
    sTbody.appendChild(frag);
  }
}

async function cargarCuenta() {
  mostrarVista("loading");
  try {
    const resp = await fetch("/api/cuenta");
    if (resp.status === 401) {
      mostrarVista("auth");
      return;
    }
    if (!resp.ok) {
      mostrarVista("error");
      return;
    }
    const data = await resp.json();
    renderizarCuenta(data);
    mostrarVista("panel");
  } catch {
    mostrarVista("error");
  }
}

async function cancelarSolicitud(id) {
  try {
    const resp = await fetch(`/api/solicitudes/${id}/cancelar`, { method: "POST" });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      throw new Error(data?.error || `Error HTTP ${resp.status}`);
    }
    anunciar("Solicitud cancelada.");
    await cargarCuenta();
  } catch (err) {
    anunciar(err.message, true);
  }
}

// Pestañas Ingresar / Crear cuenta
const authTabs = document.querySelectorAll("[data-auth-tab]");
const formIngresar = document.getElementById("form-ingresar");
const formRegistro = document.getElementById("form-registro");

authTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const objetivo = tab.dataset.authTab;
    authTabs.forEach((t) => {
      t.setAttribute("aria-selected", String(t.dataset.authTab === objetivo));
    });
    formIngresar.classList.toggle("hidden", objetivo !== "ingresar");
    formRegistro.classList.toggle("hidden", objetivo !== "registro");
    mostrarMensajeAuth("");
  });
});

formIngresar.addEventListener("submit", async (e) => {
  e.preventDefault();
  mostrarMensajeAuth("");

  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  if (!email || !password) {
    mostrarMensajeAuth("Ingresa tu correo y contraseña.");
    return;
  }

  const btn = document.getElementById("login-btn");
  btn.disabled = true;
  try {
    const resp = await fetch("/api/cuenta/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      throw new Error(data?.error || "No se pudo iniciar sesión");
    }
    await cargarCuenta();
  } catch (err) {
    mostrarMensajeAuth(err.message, true);
  } finally {
    btn.disabled = false;
  }
});

formRegistro.addEventListener("submit", async (e) => {
  e.preventDefault();
  mostrarMensajeAuth("");

  const payload = {
    nombre: document.getElementById("reg-nombre").value.trim(),
    escuela: document.getElementById("reg-escuela").value.trim(),
    email: document.getElementById("reg-email").value.trim(),
    password: document.getElementById("reg-password").value
  };

  const btn = document.getElementById("reg-btn");
  btn.disabled = true;
  try {
    const resp = await fetch("/api/cuenta/registro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      throw new Error(data?.error || "No se pudo crear la cuenta");
    }
    await cargarCuenta();
  } catch (err) {
    mostrarMensajeAuth(err.message, true);
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("cuenta-logout-btn").addEventListener("click", async () => {
  try {
    await fetch("/api/cuenta/logout", { method: "POST" });
  } catch {
    // Ignora error de red al cerrar sesión.
  }
  mostrarMensajeAuth("");
  mostrarVista("auth");
});

document.getElementById("cuenta-retry-btn").addEventListener("click", cargarCuenta);

// Aviso si viene redirigido desde el catálogo
const paramsUrl = new URLSearchParams(window.location.search);
if (paramsUrl.get("aviso") === "solicitar") {
  mostrarMensajeAuth("Inicia sesión para solicitar", false);
}

cargarCuenta();
