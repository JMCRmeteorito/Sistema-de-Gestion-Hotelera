# Changelog

Todos los cambios notables de este proyecto se documentan en este archivo.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el
versionado es [SemVer](https://semver.org/lang/es/).

## [Unreleased]

## [1.0.0] - 2026-12-15

### Agregado

- RF-05: control de dotación por habitación (stock, reabastecimiento, consumo con cargo a la reserva y alertas de existencias bajas).
- RF-06: recepción con check-in/check-out, cambio de habitación con historial y cuenta de hospedaje en JSON y PDF.
- RF-07: panel de administración con ocupación diaria, ingresos mensuales y reservas por estado; gestión de usuarios por rol.
- RF-09: protección contra reservas simultáneas sobre la misma habitación (`SELECT ... FOR UPDATE`) con prueba e2e de concurrencia.
- Suite e2e de flujo completo (`test/hotel-flow.e2e-spec.ts`) que recorre la API de punta a punta: observabilidad, autenticación, catálogo, inventario, disponibilidad, reservas, recepción, suministros y administración.

### Completado en esta entrega

- Cobertura de pruebas unitarias ≥ 70 % (ramas) y 50 pruebas e2e contra PostgreSQL real.
- Documentación final del proyecto y evidencias de monitoreo.
- Smoke test, rollback manual y despliegue en nube documentados.

## [0.2.0] - 2026-12-08

### Agregado

- Endpoint público `GET /version` que expone la versión (`APP_VERSION`) y el commit (`GIT_COMMIT`) de la imagen Docker.
- El frontend muestra la versión y el commit en ejecución en el pie de página.
- `CHANGELOG.md` y workflow `release.yml` que publica una GitHub Release con `.zip`, `SHA256SUMS.txt` y notas al crear una etiqueta `v*`.
- Frontend usa rutas relativas `/api/...` (proxy de nginx en Docker y `proxy.conf.json` en `ng serve`).

### Completado en esta entrega

- RF-02: consulta de habitaciones libres por rango de fechas y calendario mensual de ocupación.
- RF-03: reservas con validación de fechas, capacidad y solapamiento, recargo de temporada alta, código único, estados y cancelación sin cargo hasta 48 h antes.
- RF-08: login JWT con roles (Huésped, Recepcionista, Administrador).
- Dockerfile multi-etapa del backend sin privilegios con `HEALTHCHECK` y `compose.yaml` para API, frontend y PostgreSQL.

## [0.1.0] - 2026-12-05

### Agregado

- Monorepo con backend NestJS y frontend Angular, ESLint y protección de `main`.
- Pipeline de CI (`ci.yml`) con lint, pruebas unitarias y cobertura de ramas ≥ 70 % en backend.
- RF-01: catálogo de habitaciones con filtros por fechas, huéspedes, tipo y precio.
- RF-04: CRUD de tipos y habitaciones con estados operativos.
- `GET /health` y `GET /metrics` con registros estructurados en JSON.
- Base de datos PostgreSQL con migraciones y datos semilla.
