# Despliegue en la nube

Cada merge a `main` publica la imagen del backend, migra la base de datos y despliega la API y el
frontend sin intervención manual. El pipeline es [`.github/workflows/cd.yml`](../.github/workflows/cd.yml)
y la infraestructura está descrita en [`render.yaml`](../render.yaml).

## Arquitectura

```
merge a main ──▶ GitHub Actions (cd.yml)
                   │
                   ├─ 1. build-image ──▶ GHCR  ghcr.io/<usuario>/<repo>/backend:sha-<commit>
                   ├─ 2. migrate-db  ──▶ Neon  (docker run <imagen> ... migration:run)
                   ├─ 3. deploy-api  ──▶ Render (servicio web con imagen) · hook + imgURL · espera /version
                   ├─ 4. deploy-web  ──▶ Render (sitio estático) · hook + ref
                   └─ 5. smoke-test ──▶ verifica /health, /version y el frontend publicado

Navegador ──▶ Render (Angular) ──/api/*──▶ Render (NestJS) ──TLS──▶ Neon (PostgreSQL)
```

| Pieza | Servicio | Detalle |
|---|---|---|
| Imágenes | GitHub Container Registry | Etiqueta `sha-<commit>` en cada merge y `<versión>` en etiquetas `v*`. **Nunca `latest`.** |
| API | Render, servicio web con imagen | Contenedor persistente, `healthCheckPath: /health`. |
| Frontend | Render, sitio estático | Construido por Render; `/api/*` se reenvía a la API (sin CORS). |
| Base de datos | Neon | PostgreSQL estándar con el driver `pg` (el de TypeORM) sobre TCP y TLS. |

## Decisiones de diseño

- **Sin serverless.** La API es un contenedor persistente en Render y se conecta a Neon como a cualquier
  PostgreSQL (driver `pg`, conexión TCP con TLS). No se usa el driver serverless de Neon
  (`@neondatabase/serverless`) ni funciones serverless. Neon suspende por sí mismo el cómputo tras unos
  minutos sin uso; eso lo cubren los reintentos del pipeline y de TypeORM, y el pool de
  `typeorm.config.ts` (cierra conexiones ociosas a los 30 s).
- **Migraciones antes del despliegue.** El paso 2 las aplica con la misma imagen que se va a desplegar.
  Como son compatibles hacia atrás (solo agregan objetos), la versión anterior de la API sigue funcionando
  mientras tanto.
- **Imagen inmutable.** Render recibe la etiqueta exacta del commit (`imgURL`), no `latest`. Volver a una
  versión anterior es desplegar otra etiqueta.
- **Una sola URL para el navegador.** El sitio estático reenvía `/api/*` a la API, así el frontend usa las
  mismas rutas relativas que en `docker compose` y no hace falta CORS.

## Configuración inicial (una sola vez)

### 1. Neon

1. Cree un proyecto en [neon.tech](https://neon.tech). Región recomendada: **AWS US East 1 (N. Virginia)**.
2. En *Connect*, elija la conexión **directa** (host **sin** `-pooler`) y copie la cadena.
3. Déjela así (quite `channel_binding=require` si aparece; `verify-full` evita una advertencia de `pg`):

   ```
   postgresql://USUARIO:CLAVE@ep-xxxx.us-east-1.aws.neon.tech/NOMBRE_BD?sslmode=verify-full
   ```

### 2. GitHub

1. *Settings → Environments → New environment*: `production`. (Opcional: exija aprobación manual en
   *Required reviewers* para controlar cada despliegue.)
2. En ese entorno, cree el **secreto** `NEON_DATABASE_URL` con la cadena del paso anterior.
3. Las demás variables se agregan después (pasos 5 y 6).

### 3. Primera ejecución del pipeline

Haga merge a `main` (o *Actions → CD → Run workflow*). Es esperado que:

- `build-image` y `migrate-db` terminen en verde: la imagen queda en GHCR y las tablas se crean en Neon.
- `deploy-api` falle por falta de `RENDER_DEPLOY_HOOK_API`: Render aún no existe.

Anote la imagen publicada (resumen de la ejecución), por ejemplo
`ghcr.io/usuario/sistema-de-gestion-hotelera/backend:sha-a1b2c3d`.

### 4. Visibilidad del paquete en GHCR

*Perfil o repositorio → Packages → `backend` → Package settings → Change visibility → Public*, para que
Render pueda descargarlo sin credenciales. Si prefiere mantenerlo privado, cree en Render un
*Registry Credential* con un token personal de GitHub con permiso `read:packages`.

### 5. Render

1. Edite en `render.yaml` la línea `image.url` con la imagen del paso 3 (todo en minúsculas) y haga commit.
2. *New → Blueprint*, elija el repositorio. Render crea `hotel-bahia-api` y `hotel-bahia-web`.
3. Cuando pida los valores `sync: false`, escriba: `DATABASE_URL` (la misma cadena de Neon) y los
   `SEED_*` (correo y contraseña de cada usuario inicial; **no** use los valores de ejemplo).
4. Verifique la URL real de la API. Si no es `https://hotel-bahia-api.onrender.com`, corrija el destino de
   la regla `/api/*` en `render.yaml` (o en *Redirects/Rewrites* del sitio).

### 6. Conectar Render con GitHub

En *production* (GitHub → Settings → Environments):

| Tipo | Nombre | Valor |
|---|---|---|
| Secreto | `NEON_DATABASE_URL` | Cadena de Neon (paso 1) |
| Secreto | `RENDER_DEPLOY_HOOK_API` | Render → `hotel-bahia-api` → Settings → *Deploy Hook* |
| Secreto | `RENDER_DEPLOY_HOOK_WEB` | Render → `hotel-bahia-web` → Settings → *Deploy Hook* |
| Variable | `API_PUBLIC_URL` | `https://hotel-bahia-api.onrender.com` (la real) |
| Variable | `WEB_PUBLIC_URL` | `https://hotel-bahia-web.onrender.com` (la real) |

Las URL de los hooks son secretas: quien las tenga puede lanzar despliegues. No las pegue en issues,
commits ni logs.

### 7. Segunda ejecución

*Actions → CD → Run workflow*. Los cinco jobs deben quedar en verde.

### 8. Verificación

- `https://<web>.onrender.com`: carga la aplicación.
- `https://<web>.onrender.com/api/health`: `{"status":"ok",...}`.
- `https://<api>.onrender.com/version`: muestra el commit desplegado.
- [`monitoring.md`](monitoring.md): plantilla de monitores y alertas para completar.

## Qué ocurre en cada merge

1. **build-image**: construye la imagen (`linux/amd64`), la publica con la etiqueta del commit y falla si
   alguna etiqueta fuera `latest`. Pasa `APP_VERSION` y `GIT_COMMIT` para que `/version` los informe.
2. **migrate-db**: ejecuta `migration:run` con esa imagen contra Neon (3 intentos, por si Neon está despertando).
3. **deploy-api**: llama al hook de Render con `imgURL` y espera hasta 10 minutos a que `/version` informe el
   commit nuevo. Mientras la nueva versión no pase `/health`, Render mantiene la anterior.
4. **deploy-web**: pide a Render publicar el frontend de ese mismo commit.
5. **smoke-test**: verifica `/health`, `/version`, la portada del frontend y el proxy
   `/api/*` hasta que todos respondan con el commit desplegado.

Al crear una etiqueta `v*` solo se publica la imagen con la etiqueta de versión (no se despliega).

## Volver a una versión anterior

Use **Actions → Rollback - Restaurar despliegue anterior → Run workflow** e indique la
etiqueta exacta de la imagen en `image_tag` (por ejemplo `sha-a1b2c3d`). El workflow
restaura la API y republica el commit del frontend; para etiquetas de versión como
`0.3.0`, complete también `frontend_ref` con el SHA del commit correspondiente.

También puede desplegar solo la API llamando al hook con su `imgURL` (con la URL codificada):

```bash
curl -X POST "$RENDER_DEPLOY_HOOK_API&imgURL=ghcr.io%2Fusuario%2Frepo%2Fbackend%3Asha-a1b2c3d"
```

Las migraciones no se revierten solas: como son aditivas, la versión anterior sigue funcionando con el
esquema nuevo.

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `migrate-db`: `password authentication failed` o `self-signed certificate` | Cadena de Neon mal copiada o sin `?sslmode=verify-full`. |
| `migrate-db`: `denied` al descargar la imagen | El job necesita `packages: read` (ya está) y que el paquete esté vinculado al repositorio. |
| `deploy-api`: HTTP **401** | La clave del hook es inválida, por ejemplo si se regeneró en Render. Copie el hook nuevo. |
| `deploy-api`: HTTP **404** | `imgURL` inválida: salvo la etiqueta, debe coincidir con la imagen del servicio (`image.url`). |
| Render: *Image Pull Failed* | Paquete privado sin credencial, o imagen que no es `linux/amd64`. |
| `deploy-api` espera y termina en error | Revise *Logs* en Render: suele ser una variable obligatoria sin definir (`DATABASE_URL`, `JWT_SECRET`). |
| La web carga pero el login falla | La regla `/api/*` apunta a una URL equivocada de la API. |
| Primera petición muy lenta | Plan gratuito: Render apaga la API tras ~15 min sin tráfico y Neon suspende el cómputo a los ~5 min. El arranque en frío tarda unos 30-60 s. |
