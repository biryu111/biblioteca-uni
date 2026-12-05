// Gestión del tema día/noche sin destello inicial, respetando prefers-color-scheme y localStorage.

(function () {
  const CLAVE_ALMACENAMIENTO = "biblioteca-tema";

  function leerTemaGuardado() {
    try {
      const valor = window.localStorage.getItem(CLAVE_ALMACENAMIENTO);
      return valor === "dark" || valor === "light" ? valor : null;
    } catch {
      return null;
    }
  }

  function guardarTema(tema) {
    try {
      window.localStorage.setItem(CLAVE_ALMACENAMIENTO, tema);
    } catch {
      // Ignora errores si localStorage está bloqueado o lleno.
    }
  }

  function detectarPreferenciaSistema() {
    try {
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  }

  function aplicarTema(tema) {
    document.documentElement.dataset.theme = tema;
    actualizarBotones(tema);
  }

  function actualizarBotones(tema) {
    const botones = document.querySelectorAll(".theme-toggle-btn");
    const esNoche = tema === "dark";
    const etiqueta = esNoche ? "Cambiar a modo día" : "Cambiar a modo noche";
    const iconoNombre = esNoche ? "light_mode" : "dark_mode";

    botones.forEach((btn) => {
      btn.setAttribute("aria-label", etiqueta);
      btn.setAttribute("title", etiqueta);
      btn.setAttribute("aria-pressed", String(esNoche));
      const icono = btn.querySelector(".theme-toggle-icon");
      if (icono) {
        icono.textContent = iconoNombre;
      }
    });
  }

  // Aplica el tema inmediatamente antes del primer pintado para evitar destellos.
  const temaInicial = leerTemaGuardado() || detectarPreferenciaSistema();
  document.documentElement.dataset.theme = temaInicial;

  document.addEventListener("DOMContentLoaded", () => {
    actualizarBotones(document.documentElement.dataset.theme || temaInicial);

    document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const actual = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
        const siguiente = actual === "dark" ? "light" : "dark";
        guardarTema(siguiente);
        aplicarTema(siguiente);
      });
    });
  });

  // Si el usuario no guardó preferencia manual, responde a cambios del sistema.
  try {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    if (media && typeof media.addEventListener === "function") {
      media.addEventListener("change", (e) => {
        if (!leerTemaGuardado()) {
          aplicarTema(e.matches ? "dark" : "light");
        }
      });
    }
  } catch {
    // Ignora si el navegador no soporta addEventListener en matchMedia.
  }
})();
