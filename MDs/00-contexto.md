# 00 · Contexto del proyecto

**Proyecto:** Biblioteca Universitaria
**Curso:** Arquitectura de Software (IS-488), docente Ing. Richard Zapata Casaverde
**Entrega:** 10 de diciembre de 2026, 11:00 (100 puntos)
**Carpeta de trabajo:** Examen Final Laboratorio Arquitectura (los MDs están en `MDs/` y el material de apoyo, como el diseño exportado de Stitch, en `Extra/`)

## Consigna del examen
Crear un sistema libre (que no sea comercio electrónico), utilizando extensiones, y desplegarlo en Cloudflare.

## Qué construimos
Una biblioteca universitaria con dos caras:

- **Catálogo público:** cualquier persona busca libros, filtra por categoría y ve cuántos ejemplares hay disponibles. No requiere cuenta.
- **Panel del bibliotecario (protegido):** administra libros (con portada), socios, préstamos y devoluciones, y ve los préstamos vencidos.

Los lectores no inician sesión: los socios son registros que administra el bibliotecario.

## Stack
- Cloudflare Workers en JavaScript, sin framework. El mismo Worker sirve la API y los archivos estáticos (assets).
- D1 (SQLite) para libros, socios y préstamos.
- R2 para las portadas de los libros.
- Secretos del Worker para la contraseña del bibliotecario y la firma de sesión.
- Wrangler como dependencia local para probar y desplegar.
- Extensiones: MCP de Cloudflare dentro de Antigravity (solo lectura) y Stitch para diseñar la interfaz.

## Nombres exactos de los recursos
- Worker: `biblioteca-uni`
- Base D1: `biblioteca-uni-db` (binding `DB`, UUID `7a5d31dd-f0f6-4995-b540-aa1e4113e2f0`)
- Bucket R2: `biblioteca-uni-portadas` (binding `BUCKET`)
- Assets: carpeta `./public` (binding `ASSETS`)
- Secretos: `ADMIN_PASSWORD` y `SESSION_SECRET`

## Reglas obligatorias para el agente
1. Lee los cuatro MDs de la carpeta `MDs/` antes de actuar y haz **solo la fase que se te pida**.
2. **No modificar ni borrar** los recursos de la Semana 05: Worker `notas-adjuntos`, base `notas-db` y bucket `notas-archivos`. Siguen en uso.
3. **Nunca** escribas secretos (contraseñas, tokens, `SESSION_SECRET`) en archivos del proyecto ni en el chat. En local van en `.dev.vars` (incluido en `.gitignore`); en la nube, con `npx wrangler secret put`.
4. Las operaciones del MCP de Cloudflare son **solo de lectura**, salvo que yo pida otra cosa de forma explícita.
5. Todas las consultas a D1 usan sentencias preparadas con `.bind()`. Prohibido concatenar texto del usuario en SQL.
6. Código comentado en español, sin frameworks ni dependencias salvo `wrangler`.
7. Cambios mínimos. Antes de decir que una prueba pasó, muestra el comando y su salida real.
8. Tras cada fase, ejecuta `node --check` sobre los archivos JavaScript y resume lo que cambió.

## Alcance
**Dentro:** catálogo con búsqueda y filtros, panel de bibliotecario, CRUD de libros y socios, préstamos y devoluciones con reglas de negocio, portadas en R2, estadísticas.
**Fuera:** cuentas de lectores, multas en dinero, reservas, correos, pagos.

## Referencias de calidad y seguridad
- OWASP Top 10 (2021): A01 control de acceso, A03 inyección, A07 fallas de autenticación.
- ISO/IEC 27001:2022, Anexo A: 5.15 (control de acceso), 8.3 (restricción de acceso a la información), 8.5 (autenticación segura), 8.28 (codificación segura).
- ISO/IEC 25010: usabilidad, fiabilidad y seguridad como características de calidad.

## Definición de terminado
- Las pruebas de `03-plan-y-pruebas.md` pasan en local y en la URL pública.
- El Worker está desplegado en `https://biblioteca-uni.biryu-semana05.workers.dev`.
- El MCP confirma por lectura los mismos datos que muestra la API pública.
- Existe evidencia (capturas) de cada fase para el informe.
