# Monitoreo y alertas

Plantilla para registrar la configuración de monitoreo del despliegue en Render.
Completar los campos marcados con `<...>` y mantener este documento actualizado cuando
cambie el proveedor, las URLs o el procedimiento de respuesta.

## 1. Objetivo

Detectar caídas o degradación de la API y del frontend, validar que el commit
desplegado sea el esperado y definir quién responde cuando una alerta se dispara.

## 2. Endpoints monitoreados

| Servicio | URL | Método | Respuesta esperada | Frecuencia sugerida | Timeout sugerido |
|---|---|---|---|---|---|
| API health | `https://hotel-bahia-api.onrender.com/health` | `GET` | HTTP 200 y `{"status":"ok",...}` | Cada 5 min | 30 s |
| API version | `https://hotel-bahia-api.onrender.com/version` | `GET` | HTTP 200 y JSON con `version` y `commit` | Cada 15 min | 30 s |
| Frontend | `https://hotel-bahia-web.onrender.com/` | `GET` | HTTP 200 y HTML con `<app-root>` | Cada 5 min | 30 s |
| Frontend → API | `https://hotel-bahia-web.onrender.com/api/health` | `GET` | HTTP 200 y `{"status":"ok",...}` | Cada 5 min | 30 s |

Notas:

- Render puede tardar unos segundos o minutos en responder durante un despliegue o
  durante el arranque en frío del plan gratuito.
- El smoke test de `.github/workflows/cd.yml` ya verifica estos mismos flujos después
  de cada despliegue.

## 3. Proveedor de monitoreo

| Campo | Valor |
|---|---|
| Proveedor | `UptimeRobot` |
| Cuenta o workspace | `gabrielber2000@gmail.com` |
| URL del dashboard | `https://dashboard.uptimerobot.com/monitors/805008025` |
| Monitores configurados | `https://hotel-bahia-web.onrender.com/api/health` |
| Ubicaciones de chequeo | `Europe` |
| Intervalo real configurado | `Cada 5 Min.` |
| Contactos o canales de alerta | `Correo de la cuenta` |
| Horario de silencio o mantenimiento | `N/A` |
| Documentación interna del proveedor | `docs/DESPLIEGUE.md` |

### Evidencia grafica del monitor funcionando:

![Panel de UptimeRobot con monitor en estado UP](img/evidenciasmonitor.png)
## 4. Reglas de alerta

| Condición | Severidad | Acción esperada | Responsable |
|---|---|---|---|
| `/health` o `/api/health` no responde durante `2` chequeos seguidos | `<alta/media>` | `Revisar Logs y Events en Render si falla tras un despliegue, ademas ejecutar el workflow Rollback.` | `Persona 1` |
| Frontend no devuelve HTTP 200 durante `2` chequeos seguidos | `<alta/media>` | `Se revisa el sitio estatico en Render junto a su ultimo deploy` | `Persona 1` |
| `/version` no coincide con el commit esperado después de un despliegue | `<alta>` | `Revisar Render y considerar rollback`| `Persona 2` |
| Latencia p95 superior a `2 segundos` durante `30 min.` | `<media>` | `Se hace una revision manual al ser una funcion de paga, más no gratuita` | `Persona 2` |
| Errores 5xx superiores al `5%` durante `15 min.` | `<alta>` | `Revisor logs de Render y /metrics que la cubren parcialmente` | `Persona 1` |

## 5. Respuesta ante incidentes

1. Confirmar si la caída es de la API, del frontend o de ambas usando la tabla de
   endpoints monitoreados.
2. Revisar los despliegues y logs recientes en Render:
   - API: `https://dashboard.render.com` → `hotel-bahia-api` → **Logs** / **Events**.
   - Web: `https://dashboard.render.com` → `hotel-bahia-web` → **Logs** / **Events**.
3. Si el fallo empezó después de un merge a `main`, revisar la ejecución de
   **CD - Despliegue en la nube** en GitHub Actions, incluido el job `smoke-test`.
4. Si el despliegue está fallando, usar **Actions → Rollback - Restaurar despliegue
   anterior → Run workflow** con la etiqueta de la imagen anterior, por ejemplo
   `sha-a1b2c3d`. Para una etiqueta de versión como `0.3.0`, indicar también el
   `frontend_ref` con el SHA del commit correspondiente.
5. Registrar el incidente: hora de detección, impacto, causa probable, acción tomada
   y seguimiento en `<herramienta de incidentes o bitácora>`.

## 6. Verificación periódica

Realizar esta revisión cada `<mensual / trimestral>`:

- [ ] Todos los monitores están activos y apuntan a las URLs correctas.
- [ ] Las alertas llegan al canal esperado y no están en silencio.
- [ ] Los contactos y responsables siguen vigentes.
- [ ] El procedimiento de rollback se probó o se revisó con el equipo.
- [ ] Este documento refleja el proveedor y la configuración reales.
