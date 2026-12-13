# Auditoría de seguridad del repositorio

**Fecha de revisión:** 13 de diciembre de 2026  
**Alcance:** archivos versionados, reglas de exclusión de Git y configuración visible del proyecto entregado.

## Comprobaciones realizadas

| Comprobación | Resultado |
|---|---|
| Archivos `.env` versionados | No se encontraron `.env` ni `backend/.env` entre los archivos registrados por Git. |
| Historial de Git para `.env` | No se encontraron commits que hayan agregado esos archivos mediante las rutas `.env` o `backend/.env`. |
| Reglas de `.gitignore` | Se excluyen `.env` y `.env.*`; se permite mantener `.env.example` como plantilla. |
| Exclusión efectiva en el árbol entregado | Los archivos locales `.env` y `backend/.env` están ignorados por Git. No deben distribuirse ni añadirse al repositorio. |
| Plantillas de entorno | `.env.example` y `backend/.env.example` se mantienen como plantillas; deben contener valores ficticios o marcadores, nunca credenciales de producción. |
| Referencias a credenciales en workflows | Las credenciales de despliegue se consumen mediante secretos de GitHub Actions, no mediante valores escritos en el README. |
| Patrones de claves privadas y tokens conocidos | La búsqueda en archivos versionados no detectó claves privadas PEM, tokens GitHub `ghp_`/`github_pat_` ni claves AWS `AKIA`. |

## Observaciones

- La búsqueda automatizada de posibles secretos produjo coincidencias en variables de ejemplo, valores de prueba de CI y pruebas unitarias. Esos valores corresponden a datos de demostración/ejecución de pruebas, no a credenciales de producción identificadas durante esta revisión.
- La presencia de archivos `.env` locales en una copia de trabajo no implica que estén versionados. Aun así, esos archivos contienen configuración privada y deben mantenerse fuera de los ZIP de distribución, capturas, commits y entregas públicas. Las plantillas `.env.example` incluyen credenciales demostrativas para el entorno local; deben cambiarse y nunca reutilizarse en producción.
- El repositorio utiliza secretos del entorno `production`, entre ellos `NEON_DATABASE_URL`, `RENDER_DEPLOY_HOOK_API` y `RENDER_DEPLOY_HOOK_WEB`. Su existencia y sus valores deben administrarse desde la configuración privada de GitHub y Render.
- El repositorio contiene etiquetas Git desde `v0.1.0` hasta `v0.5.0`, mientras que el `CHANGELOG.md` revisado solo documenta `v0.1.0` y `v0.2.0`. Antes de la entrega final, se deben completar las entradas de las versiones intermedias o explicar formalmente su ausencia. La existencia de etiquetas Git tampoco demuestra por sí sola que haya Releases publicadas en GitHub.
- Una revisión estática no garantiza la ausencia absoluta de secretos. Antes de publicar, el equipo debe revisar los cambios, los logs de CI/CD, los artefactos de Release y cualquier archivo agregado recientemente.

## Recomendaciones para mantener la seguridad

1. No ejecutar `git add .env` ni `git add -f` sobre archivos de entorno.
2. Mantener `.env.example` sin contraseñas reales, tokens ni cadenas de conexión funcionales.
3. Utilizar contraseñas y claves JWT distintas para desarrollo, pruebas y producción.
4. Guardar secretos de producción en GitHub Actions/Render y limitar quién puede consultarlos o modificarlos.
5. Si una credencial llega a publicarse, revocarla o rotarla inmediatamente y revisar el historial del repositorio.
6. Repetir esta auditoría antes de cada release importante.

## Conclusión

En el alcance revisado no se identificaron archivos `.env` versionados ni coincidencias con los patrones conocidos de claves privadas, tokens de GitHub o claves AWS. Se confirmó que las reglas de `.gitignore` excluyen los archivos de entorno locales. Esta conclusión se limita a la revisión estática descrita y no sustituye la gestión segura de secretos en los servicios externos.
