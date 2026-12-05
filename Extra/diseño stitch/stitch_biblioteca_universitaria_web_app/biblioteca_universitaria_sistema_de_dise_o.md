---
name: "Biblioteca Universitaria"
description: "Sistema de diseño académico, cálido y moderno para una biblioteca universitaria en español, con tipografía Fraunces e Inter, paleta azul marino, ámbar y crema, y esquinas de 14 px."
---

## Overview

**Biblioteca Universitaria** combina la calidez editorial de una biblioteca clásica con la claridad funcional de una aplicación web contemporánea. El sistema está diseñado para estudiantes, docentes y personal bibliotecario en escritorio y celular, priorizando la legibilidad, la calma visual y el contraste accesible (WCAG AA).

El estilo visual es **académico, cálido y moderno**: superficies en tono crema papel, encabezados editoriales en **Fraunces**, texto funcional en **Inter**, tarjetas con esquinas redondeadas de `14 px` y sombras suaves y difusas que separan el contenido sin ruido visual.

## Colors

La paleta parte de los colores institucionales de la biblioteca, preservando sus valores exactos y acompañándolos con tonos de superficie y texto de alto contraste:

- **Azul marino (`primary`: `#1B365D`):** Color principal de identidad, encabezados, enlaces activos y acciones institucionales.
- **Ámbar (`accent`: `#E8A33D`):** Color de acento cálido para llamadas a la acción principales (como "Acceso bibliotecario", "Entrar" y "Nuevo libro") con texto oscuro `#2A1800` para garantizar contraste AA.
- **Crema (`surface`: `#FAF6EE`) y Tinta (`on-surface`: `#1F2937`):** Fondo principal cálido tipo papel con tipografía oscura de alta legibilidad y tarjetas blancas elevadas (`surface-container`: `#FFFFFF`).
- **Verde (`success`: `#2E7D5B`):** Exclusivo para estado "Disponible" y confirmaciones positivas.
- **Rojo (`error`: `#C0392B`):** Exclusivo para estados "Agotado", "Vencido", alertas y acciones destructivas.

```yaml
colors:
  primary: "#1B365D"
  on-primary: "#FFFFFF"
  primary-container: "#ECF0FF"
  on-primary-container: "#143057"
  primary-hover: "#143057"
  accent: "#E8A33D"
  on-accent: "#2A1800"
  accent-container: "#FFEEDD"
  on-accent-container: "#462B00"
  accent-hover: "#C3841E"
  surface: "#FAF6EE"
  on-surface: "#1F2937"
  on-surface-muted: "#484741"
  surface-container: "#FFFFFF"
  surface-container-low: "#F4F0E8"
  surface-container-high: "#E6E2DA"
  outline: "#918E89"
  outline-variant: "#E6E2DA"
  success: "#2E7D5B"
  on-success: "#FFFFFF"
  success-container: "#E2F4EA"
  on-success-container: "#003824"
  error: "#C0392B"
  on-error: "#FFFFFF"
  error-container: "#FFEDEA"
  on-error-container: "#690001"
```

## Typography

Estrategia tipográfica dual alojada en Google Fonts: **Fraunces** (serif editorial con personalidad académica) para títulos y métricas destacadas, e **Inter** (sans-serif geométrica y legible) para buscadores, tablas, etiquetas, insignias y cuerpo de texto.

Cada nivel mayor a `32px` incluye su equivalente `-mobile` para garantizar una jerarquía cómoda en pantallas pequeñas (`390px`). Los datos numéricos y códigos llevan `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Fraunces"
    fontSize: 40px
    fontWeight: 600
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Fraunces"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Fraunces"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Fraunces"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Fraunces"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

El diseño utiliza una cuadrícula fluida en celular (`1–2` columnas con margen lateral de `16px`) y un contenedor centrado de ancho máximo `1200px` en escritorio (`24px` de margen y `24px` de separación entre columnas). La escala de espaciado parte de una base de `4px` / `8px`.

- En el **Catálogo público**, las tarjetas de libros se organizan en una grilla responsiva de `1` columna en móvil muy estrecho, `2` en móvil/tablet y `3–4` en escritorio, manteniendo siempre proporción `2:3` en las portadas.
- En el **Panel de bibliotecario**, las 4 tarjetas de resumen forman una fila de `4` columnas en escritorio (`2x2` en celular) y las tablas permiten desplazamiento horizontal limpio en pantallas pequeñas.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

La jerarquía visual combina **capas tonales** (`#FAF6EE` base → `#F4F0E8` áreas secundarias → `#FFFFFF` tarjetas y modales) con **sombras suaves** tintadas en azul marino muy tenue (`rgba(27, 54, 93, 0.06)` en reposo y `rgba(27, 54, 93, 0.12)` al pasar el cursor), evitando bordes gruesos o sombras negras duras. Las líneas divisorias usan `outline-variant` (`#E6E2DA`) de `1px`.

## Shapes

Todas las tarjetas, botones, campos de búsqueda, portadas de libros, modales y contenedores principales comparten esquinas redondeadas de **14 px** (`rounded-DEFAULT` / `rounded-md`). Las insignias de disponibilidad, chips de categoría e interruptores usan forma de píldora (`rounded-full`), y las miniaturas pequeñas o celdas internas anidadas reducen el radio a `8 px` (`rounded-sm`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 14px
  md: 14px
  lg: 18px
  full: 9999px
```

## Motion & Micro-interaction

El movimiento es ligero, orgánico y funcional:
- Las tarjetas del catálogo aparecen en cascada sutil al cargar (`fade-up`) y se elevan suavemente (`translateY(-2px)`) al pasar el mouse.
- Botones, chips y enlaces responden en `150ms–250ms` únicamente animando `transform`, `opacity` y colores (`transition-colors`, `transition-transform`).
- Todo movimiento respeta `@media (prefers-reduced-motion: reduce)` desactivando transiciones y animaciones de entrada.

```yaml
motion:
  interactive:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  card-hover:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tono:** Académico, cercano, claro y respetuoso. Todo el texto de la interfaz está en **español**.
- **Mayúsculas:** Tipo oración (*Sentence case*) en encabezados, botones, etiquetas y pestañas (por ejemplo, "Acceso bibliotecario", "Solo disponibles", "Registrar devolución").
- **Acciones:** Verbos claros que describen el resultado ("Entrar", "Registrar devolución", "Guardar libro", "Reintentar").
- **Estados:**
  - Carga: Esqueletos suaves que imitan la silueta de las tarjetas `2:3`.
  - Sin resultados: Mensaje empático con sugerencia de limpiar filtros ("No encontramos libros con esos criterios").
  - Error: Mensaje directo y botón "Reintentar".
- **Accesibilidad:** Contraste mínimo AA en todos los pares texto/fondo, etiquetas `<label>` explícitas, foco visible en azul marino/ámbar, navegación completa por teclado y anuncios dinámicos mediante `aria-live="polite"`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
