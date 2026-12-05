# 02 · Interfaz (brief para Stitch)

## Identidad visual
Aspecto académico y cálido, moderno y limpio, pensado para escritorio y celular. Textos en español.

- **Colores:** azul marino `#1B365D` (principal), ámbar `#E8A33D` (acento y botones), crema `#FAF6EE` (fondo), tinta `#1F2937` (texto), verde `#2E7D5B` (disponible), rojo `#C0392B` (agotado o vencido).
- **Tipografía:** títulos en Fraunces (serif) y texto en Inter.
- **Forma:** esquinas redondeadas de 14 px, sombras suaves, portadas con proporción 2:3.
- **Movimiento:** ligero. Tarjetas que aparecen en cascada, elevación al pasar el mouse, transiciones de 150 a 250 ms. Respetar `prefers-reduced-motion`.

## Pantallas

**1. Catálogo público (`index.html`)**
Encabezado con el nombre "Biblioteca Universitaria" y el botón "Acceso bibliotecario". Sección principal con un buscador grande ("Busca por título, autor o código"). Debajo, chips de categoría (Todas, Software, Algoritmos, Redes, Bases de datos, Literatura) y un interruptor "Solo disponibles". Grilla de tarjetas: portada (con una ilustración de marcador de posición si no hay), título, autor, categoría y una insignia "Disponible 2 de 3" en verde o "Agotado" en rojo. Contador de resultados. Estados de cargando (esqueletos), sin resultados y error con botón "Reintentar". Al tocar una tarjeta, un detalle en ventana con la portada grande y los datos.

**2. Acceso (`admin.html` sin sesión)**
Tarjeta centrada con un solo campo de contraseña, botón "Entrar" y espacio para el mensaje de error.

**3. Panel (`admin.html` con sesión)**
Barra superior con "Cerrar sesión". Cuatro tarjetas de resumen: libros, ejemplares disponibles, préstamos activos y préstamos vencidos (en rojo si es mayor que cero). Tres pestañas:
- **Libros:** tabla con miniatura, código, título, autor, disponibles sobre total y acciones (editar, cambiar portada, eliminar con confirmación). Botón "Nuevo libro" con formulario (código, título, autor, categoría, año, ejemplares) y zona de arrastrar la portada (JPG, PNG o WebP de hasta 2 MB).
- **Socios:** tabla y formulario (código, nombre, escuela, correo).
- **Préstamos:** formulario rápido para registrar un préstamo (código de socio y código de libro, "vence en 7 días"), filtro Activos, Vencidos o Todos, y tabla con el estado en chips (activo azul, vencido rojo, devuelto gris) y el botón "Registrar devolución".

## Accesibilidad
Contraste AA, etiquetas en todos los campos, foco visible, uso completo con teclado, mensajes dinámicos en una región `aria-live`, y diseño adaptable a celular.

## Prompt para pegar en Stitch
```
Diseña una web app responsive en español para una Biblioteca Universitaria, con aspecto académico, cálido y moderno. Paleta: azul marino #1B365D, ámbar #E8A33D, fondo crema #FAF6EE, texto #1F2937, verde #2E7D5B para "disponible" y rojo #C0392B para "agotado/vencido". Títulos en Fraunces y texto en Inter, esquinas de 14 px y sombras suaves.

Pantalla 1, catálogo público: encabezado con nombre y botón "Acceso bibliotecario", buscador grande, chips de categoría, interruptor "Solo disponibles" y grilla de tarjetas de libros con portada 2:3, título, autor, categoría e insignia de disponibilidad ("Disponible 2 de 3" o "Agotado"). Incluye estados de carga, sin resultados y error.
Pantalla 2, acceso: tarjeta centrada con campo de contraseña y botón "Entrar".
Pantalla 3, panel de bibliotecario: 4 tarjetas de resumen (libros, ejemplares disponibles, préstamos activos, préstamos vencidos) y pestañas Libros, Socios y Préstamos, con tablas, formularios, zona de arrastrar portada y botón "Registrar devolución".
Animaciones ligeras en tarjetas y botones.
```

## Qué hacer con el resultado de Stitch
1. Exporta o copia el HTML y CSS generados y guárdalos en una carpeta aparte, `Extra/diseno-stitch/` (no dentro de `public/`).
2. Pide a Antigravity que los adapte a `public/index.html`, `public/admin.html` y `public/styles.css`. Si el código exportado trae scripts desde un CDN, que los reemplace por CSS propio.
3. Los datos de ejemplo del diseño **no** se incrustan: todo se carga desde la API con `fetch`.
