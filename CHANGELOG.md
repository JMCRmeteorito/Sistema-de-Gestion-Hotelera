# Changelog

Todos los cambios notables de este proyecto se documentan en este archivo.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el
versionado es [SemVer](https://semver.org/lang/es/).

## [Unreleased]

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
