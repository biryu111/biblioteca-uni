# 03 · Plan de trabajo y pruebas

Las fases van en orden. Cada lote tiene 3 o 4 pasos: se ejecuta, se revisa el resultado y recién entonces se sigue. Las operaciones del MCP son de lectura. Los recursos nuevos se crean con Wrangler.

## Fase 1 · Recursos en Cloudflare

**Lote 1**
1. `npx wrangler whoami`: confirma que la cuenta es la misma que usa el MCP.
2. `npx wrangler d1 create biblioteca-uni-db`. Copia el `database_id` (si pregunta si lo agrega a la configuración, responde que no).
3. `npx wrangler r2 bucket create biblioteca-uni-portadas`
4. Verifica por MCP, en el chat de Antigravity:
```
Usa el servidor MCP cloudflare, lista mis bases D1 y mis buckets R2 y confirma que existen biblioteca-uni-db y biblioteca-uni-portadas. Muéstrame el nombre de la herramienta MCP invocada y el UUID de la base. Solo lectura.
```
Compara el UUID con el del panel de Cloudflare, en D1.

## Fase 2 · Construcción con Antigravity

**Fase 2.0, diseño:** genera la interfaz en Stitch con el prompt de `02-ui-stitch.md` y guarda el código exportado en `Extra/diseno-stitch/`.

Pega cada prompt por separado y revisa el resultado antes de pasar al siguiente.

**Prompt 2.1, estructura**
```
Lee los cuatro MDs de la carpeta MDs/ (00-contexto.md, 01-arquitectura.md, 02-ui-stitch.md y 03-plan-y-pruebas.md). Haz solo la FASE 2.1: crea package.json con wrangler como dependencia local y los scripts dev y deploy, .gitignore (.dev.vars, node_modules, .wrangler), wrangler.jsonc según 01 con una compatibility_date admitida por la versión instalada y este database_id real: 7a5d31dd-f0f6-4995-b540-aa1e4113e2f0, y las carpetas src/ y public/. No implementes lógica todavía. Muéstrame los archivos.
```

Después de este prompt, ejecuta `npm install` en la terminal si el agente no lo hizo.

**Prompt 2.2, datos**
```
FASE 2.2: crea schema.sql exactamente como figura en 01-arquitectura.md. Dime los comandos para ejecutarlo dos veces en local y cómo comprobar que quedan 6 libros, 3 socios y 3 préstamos.
```

**Prompt 2.3, API pública**
```
FASE 2.3: implementa en src/index.js el manejador fetch con el router, las respuestas JSON de error, las cabeceras de seguridad y los endpoints públicos: GET /api/libros (q, categoria, disponibles), GET /api/libros/:id, GET /api/portadas/:key (desde R2), GET /api/estadisticas y GET /api/sesion. Devuelve 404 JSON para otras rutas /api/ y 405 con Allow para métodos no permitidos. Lo que no sea /api/ se entrega con env.ASSETS.fetch(request). Usa .bind() en cada consulta. Ejecuta node --check y resume los cambios.
```

**Prompt 2.4, bibliotecario**
```
FASE 2.4: añade a src/index.js la autenticación (login, logout y cookie firmada con HMAC según 01) y los endpoints de bibliotecario: CRUD de libros, subida de portada a R2 con validación de tamaño y de firma del archivo, socios, y préstamos y devoluciones con todas las reglas de negocio usando DB.batch. Verifica la cabecera Origin en las operaciones que modifican datos. Crea .dev.vars.example con los nombres ADMIN_PASSWORD y SESSION_SECRET y valores vacíos: yo crearé .dev.vars con los valores reales y no debes escribir ningún secreto. Ejecuta node --check y resume los cambios.
```

**Prompt 2.5, interfaz**
```
FASE 2.5: construye la interfaz en public/ a partir del diseño exportado de Stitch (carpeta Extra/diseno-stitch/): catálogo en index.html, panel en admin.html, styles.css, js/catalogo.js y js/admin.js. Todo se carga desde la API, sin datos incrustados, con estados de carga, vacío y error, etiquetas accesibles y datos pintados con textContent. Si el diseño trae scripts de CDN, reemplázalos por CSS propio. Dime cómo reconocer el resultado en el navegador.
```

## Fase 3 · Pruebas en local

**Lote 2**
1. Copia `.dev.vars.example` a `.dev.vars` y completa tus valores. Para `SESSION_SECRET` genera uno aleatorio con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. No pegues esos valores en el chat.
2. `npx wrangler d1 execute biblioteca-uni-db --local --file=./schema.sql`
3. `npx wrangler dev`
4. Abre la dirección local que imprime Wrangler y revisa que el catálogo muestre 6 libros.

**Pruebas.** Anota para cada una la entrada, la salida real y si coincide. Las de bibliotecario se pueden hacer desde el panel o con `curl.exe`.

- **T1.** `GET /api/libros` → 200 con 6 libros. LIB-001 con 2 disponibles y LIB-002 con 0.
- **T2.** `GET /api/libros?q=clean` → 2 libros (LIB-001 y LIB-003).
- **T3.** `POST /api/libros` sin sesión → 401. `POST /api/estadisticas` → 405 con `Allow: GET`. `GET /api/inexistente` → 404 JSON.
- **T4.** Login con contraseña incorrecta → 401. Con la correcta → 200 y cookie `HttpOnly`.
- **T5.** Préstamo de S-003 con LIB-004 → 201. LIB-004 queda con 3 disponibles.
- **T6.** Préstamo de S-003 con LIB-002 → 409 (sin ejemplares).
- **T7.** Préstamo de S-002 con LIB-005 → 409 (tiene un préstamo vencido).
- **T8.** Préstamo de S-001 con LIB-003 → 201 (pasa a 3 activos). Luego S-001 con LIB-005 → 409 (límite de 3).
- **T9.** Devolver el préstamo 2 (de S-002) → 200. LIB-002 pasa a 1 disponible y S-002 ya puede pedir LIB-005 (201).
- **T10.** Subir un PNG válido de menos de 2 MB a LIB-001 → 200 y `GET /api/portadas/...` → 200 con `image/png`. Subir un archivo de texto renombrado a `.png`, o uno de más de 2 MB → 415 o 413.
- **T11.** Eliminar LIB-001 mientras tiene un préstamo activo → 409.
- **T12.** Detén Wrangler con Ctrl+C y vuelve a ejecutarlo: los datos persisten. Ejecuta de nuevo `schema.sql` y comprueba que las filas de prueba no se duplican.

En las herramientas de desarrollo del navegador, pestaña Red, localiza la respuesta de `/api/libros` que alimenta el catálogo.

**Prompt de diagnóstico** (si una prueba falla):
```
Compara la prueba esperada [pegar caso] con la salida real [pegar salida]. Revisa la petición, el manejador y la consulta o la validación implicada. Identifica la causa con evidencia del archivo. Si existe un defecto, aplica el cambio mínimo y dime exactamente qué prueba repetir. Si coincide, explica qué parte del código garantiza ese resultado.
```
Si aparece "no such table", revisa que aplicaste `schema.sql` con `--local` en esta carpeta. Si `/api/libros` devuelve HTML, revisa `run_worker_first` y el orden de las rutas. Si el agente afirma que una prueba pasó, pide el comando y su salida.

## Fase 4 · Publicar

**Lote 3**
1. `npx wrangler d1 execute biblioteca-uni-db --remote --file=./schema.sql`
2. `npx wrangler deploy`. Copia la URL HTTPS que imprime (debería ser `https://biblioteca-uni.biryu-semana05.workers.dev`).
3. `npx wrangler secret put ADMIN_PASSWORD` y luego `npx wrangler secret put SESSION_SECRET`. Pega los valores en la terminal, nunca en el chat.
4. Abre la URL y repite T1, T3 y T4 desde el navegador. Después prueba T5 desde el panel.

Si el local funcionó y la URL pública falla, compara el UUID del binding con el UUID remoto y confirma que ejecutaste `schema.sql` con `--remote`. Hasta que existan los secretos, el login responde 503.

## Fase 5 · Verificación por dos rutas

**Lote 4**
```
Usa el MCP cloudflare para ejecutar una consulta de lectura en D1 sobre biblioteca-uni-db: SELECT codigo, ejemplares_disponibles FROM libros ORDER BY codigo. Muestra la operación MCP utilizada y las filas observadas. Compara con esta respuesta real de la API pública: [pegar el JSON de /api/libros]. Informa las diferencias que encuentres.
```
Deben coincidir tres evidencias: la respuesta directa de D1 por MCP, el JSON del Worker y lo que muestra el catálogo. Revisa también en el panel de R2 que exista el objeto de la portada que subiste.

## Evidencias para el informe
1. MCP conectado y la llamada de lectura con el nombre de la herramienta.
2. Creación de D1 y R2, y el UUID comparado con el panel.
3. Diseño en Stitch (pantallas) y los prompts usados en cada fase.
4. Estructura del proyecto y `wrangler.jsonc`.
5. Pruebas T1 a T12 con entrada, salida y resultado.
6. Despliegue con la URL pública, y la aplicación abierta desde esa URL.
7. Verificación por MCP contra la API.
8. Panel de D1 y de R2 con los datos reales.
9. Problemas encontrados y cómo se resolvieron.

El informe seguirá la estructura de siempre: introducción, desarrollo, resumen y conclusiones, con formato APA 7 y carátula.
