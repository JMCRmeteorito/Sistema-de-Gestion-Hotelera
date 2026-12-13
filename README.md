# Sistema-de-Gestion-Hotelera

Sistema de Gestión Hotelera con despliegue continuo en la nube: Aplicación web para el Hotel Bahía (ficticio) que permita ver  habitaciones, consultar disponibilidad, reservar, administrar el inventario y operar la  recepción.

## Acceso al sistema

Las siguientes direcciones están registradas en la configuración y documentación del despliegue:

- **Aplicación web:** https://hotel-bahia-web.onrender.com/
- **API:** https://hotel-bahia-api.onrender.com/
- **Estado de la API:** https://hotel-bahia-api.onrender.com/health
- **Versión desplegada:** https://hotel-bahia-api.onrender.com/version

> La disponibilidad de estos servicios depende del estado de Render y de la configuración del entorno de producción. Si una URL cambia, actualice también `API_PUBLIC_URL`, `WEB_PUBLIC_URL` y la regla `/api/*` de `render.yaml`, según corresponda.

## Tecnologías

- **Backend:** NestJS, TypeScript, TypeORM y PostgreSQL.
- **Frontend:** Angular y TypeScript.
- **Contenedores:** Docker y Docker Compose.
- **Integración y despliegue continuo:** GitHub Actions y GitHub Container Registry (GHCR).
- **Servicios en la nube:** Neon (PostgreSQL) y Render (API y frontend).

## Funcionalidades principales

- Catálogo de habitaciones con capacidad, tarifa, amenidades e imágenes.
- Consulta de disponibilidad por fechas y calendario de ocupación.
- Reservas con validaciones de fechas, capacidad y solapamiento, cálculo de tarifa y cancelación.
- Administración de tipos, habitaciones y sus estados operativos.
- Autenticación JWT y permisos por roles: Huésped, Recepcionista y Administrador.
- Gestión de dotación y consumos de minibar.
- Procesos de check-in, check-out, cambio de habitación y generación de cuenta en PDF.
- Panel administrativo con indicadores de ocupación, ingresos y reservas.
- Endpoints operativos `/health`, `/metrics` y `/version`.

## Requisitos para ejecución local

- Git.
- Docker Desktop o Docker Engine con el complemento Docker Compose.

### Levantar el proyecto con Docker

1. Clone el repositorio y entre en la carpeta del proyecto:

   ```bash
   git clone https://github.com/JMCRmeteorito/Sistema-de-Gestion-Hotelera.git
   cd Sistema-de-Gestion-Hotelera
   ```

2. Cree el archivo de variables de entorno a partir de la plantilla:

   **Linux/macOS:**
   ```bash
   cp .env.example .env
   ```

   **Windows PowerShell:**
   ```powershell
   Copy-Item .env.example .env
   ```

3. Edite `.env` y configure contraseñas y claves propias para el entorno local. No reutilice credenciales de producción ni comparta este archivo.
4. Construya e inicie los servicios:

   ```bash
   docker compose up --build -d
   ```

5. Consulte los servicios:

   | Servicio | Dirección local |
   |---|---|
   | Frontend | `http://localhost:8080` |
   | API a través de Nginx | `http://localhost:8080/api/health` |
   | API directa | `http://localhost:3000` |
   | PostgreSQL | `localhost:5434` |

Para consultar los registros:

```bash
docker compose logs -f
```

Para detener los servicios:

```bash
docker compose down
```

Para eliminar también los volúmenes y los datos locales de PostgreSQL:

```bash
docker compose down -v
```

**Advertencia:** el comando `down -v` elimina los datos persistidos de la base de datos local.

## Estructura del repositorio

```text
.
├── backend/              # API NestJS, lógica de negocio, migraciones y pruebas
├── frontend/             # Aplicación Angular
├── docs/                 # Guías de despliegue, monitoreo y auditoría
├── .github/workflows/    # CI, CD, releases y rollback
├── compose.yaml          # Entorno local con Docker Compose
├── render.yaml           # Definición de servicios en Render
├── CHANGELOG.md          # Historial de cambios por versión
└── README.md             # Documentación principal
```

## Pruebas y validaciones

Los comandos se ejecutan desde la carpeta correspondiente, después de instalar las dependencias con `npm ci`.

**Backend:**

```bash
cd backend
npm ci
npm run lint
npm run test:cov
npm run test:e2e
```

**Frontend:**

```bash
cd frontend
npm ci
npm run lint
npm test
npm run build
```

La integración continua ejecuta validaciones de lint, pruebas y compilación en GitHub Actions. Consulte la pestaña **Actions** del repositorio para revisar el resultado de cada ejecución.

## Despliegue en la nube

El despliegue automatizado está definido en [`.github/workflows/cd.yml`](.github/workflows/cd.yml) y explicado con mayor detalle en [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md).

En términos generales, al integrar cambios en `main`, el pipeline construye y publica la imagen del backend en GHCR, ejecuta las migraciones en Neon, solicita a Render desplegar la API y el frontend, y ejecuta pruebas de humo sobre los servicios publicados.

La configuración de producción utiliza secretos y variables del entorno `production` de GitHub. Entre ellos se encuentran `NEON_DATABASE_URL`, `RENDER_DEPLOY_HOOK_API`, `RENDER_DEPLOY_HOOK_WEB`, `API_PUBLIC_URL` y `WEB_PUBLIC_URL`. Sus valores deben configurarse directamente en GitHub/Render; **nunca deben escribirse en el repositorio, en este README ni en los registros de ejecución**.

## Guía para entregar una nueva versión

El proyecto utiliza etiquetas de versión con el esquema de versionado semántico (SemVer): `MAJOR.MINOR.PATCH`.

1. **Preparar los cambios.** Finalice las tareas de la versión en ramas de trabajo y solicite su revisión mediante un Pull Request hacia `main`.
2. **Validar el proyecto.** Compruebe que las ejecuciones de CI estén correctas y que las pruebas, el lint y la compilación finalicen sin errores.
3. **Actualizar el changelog.** Registre en [`CHANGELOG.md`](CHANGELOG.md) las funcionalidades, correcciones y cambios incluidos en la versión.
4. **Integrar los cambios.** Apruebe y combine los Pull Requests en `main`. Compruebe que el pipeline de CD haya terminado correctamente y que los endpoints `/health` y `/version`, además del frontend, respondan como se espera.
5. **Crear la etiqueta de versión.** Desde la rama `main`, actualizada con los cambios aprobados, cree una etiqueta anotada. Ejemplo para la entrega final:

   ```bash
   git switch main
   git pull origin main
   git tag -a v1.0.0 -m "Release v1.0.0"
   git push origin v1.0.0
   ```

   Sustituya `v1.0.0` por la versión que corresponda a la entrega. No reutilice una etiqueta existente.
6. **Revisar la publicación.** En GitHub, abra **Actions** y compruebe la ejecución del workflow `Release`. Después, entre en **Releases** y verifique que se haya creado la versión con sus notas, el archivo ZIP del código fuente y `SHA256SUMS.txt`.
7. **Conservar la evidencia.** Registre la etiqueta, el enlace de la Release y el resultado de las validaciones como evidencia de la entrega.

Al publicar una etiqueta `v*`, el workflow [`release.yml`](.github/workflows/release.yml) genera los artefactos de la Release. El workflow de CD también publica la imagen Docker con la etiqueta de versión; la publicación de una etiqueta no equivale por sí sola a un despliegue de producción.

Para restaurar una versión anterior, siga el procedimiento de [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md) y utilice el workflow manual **Rollback - Restaurar despliegue anterior**. No modifique ni elimine etiquetas publicadas para simular un rollback.

## Seguridad y manejo de credenciales

- Los archivos `.env` y `backend/.env` son locales y están excluidos del control de versiones mediante `.gitignore`.
- Los archivos `.env.example` contienen únicamente nombres de variables y valores de ejemplo; no deben incluir credenciales reales.
- Las claves JWT, contraseñas de base de datos, credenciales iniciales y URLs de deploy hooks deben mantenerse fuera del repositorio y configurarse como secretos del entorno correspondiente.
- Si una credencial se expone, debe revocarse o rotarse inmediatamente. Eliminarla de un archivo o commit no invalida la credencial expuesta.
- Consulte [`docs/AUDITORIA_SEGURIDAD.md`](docs/AUDITORIA_SEGURIDAD.md) para conocer el alcance y el resultado de la revisión realizada para esta entrega.

## Declaración de uso de inteligencia artificial

Cabe aclara que durante el desarrollo y la preparación de la documentación del proyecto se utilizaron diferentes modelos de IA como herramientas de apoyo para comprender errores técnicos, explorar alternativas de solución y mejorar la redacción y organización de algunos contenidos. Las sugerencias generadas por esta herramientas fueron revisadas por nosotros mismos. Asimismo, conservamos la responsabilidad sobre el diseño, la implementación, las pruebas, la validación de resultados y la entrega final del sistema.

## Documentación adicional

- [Guía de despliegue](docs/DESPLIEGUE.md)
- [Monitoreo y disponibilidad](docs/monitoring.md)
- [Auditoría de seguridad del repositorio](docs/AUDITORIA_SEGURIDAD.md)
- [Historial de cambios](CHANGELOG.md)

## Repositorio

https://github.com/JMCRmeteorito/Sistema-de-Gestion-Hotelera
