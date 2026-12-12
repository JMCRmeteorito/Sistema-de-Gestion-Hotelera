# Sistema-de-Gestion-Hotelera
Sistema de Gestión Hotelera con despliegue continuo en la nube: Aplicación web para el Hotel Bahía (ficticio) que permita ver  habitaciones, consultar disponibilidad, reservar, administrar el inventario y operar la  recepción.


# //--// SE ACTUALIZO LA DOCUMENTACION CON LO SIGUIENTES PASOS //--//

## Pasos para la ejecucion local con Docker:

```bash
cp .env.example .env     # en Windows: copy .env.example .env, este .env se crea en la raiz del repo
docker compose up --build # no confundir .env de la raiz con .env en backend/ para el docker run
```

- Frontend: http://localhost:8080
- API (a través de nginx): http://localhost:8080/api/health
- API directa: http://localhost:3000
- PostgreSQL: localhost:5434

Para detener todo se utiliza: `docker compose down` 
(agregar `-v` para borrar también la base de datos).

## Como desplegar en la nube:

Cada merge a `main` publica la imagen en GHCR, se migra la base de datos en Neon y despliega la API junto el frontend en Render. 

Si se requiere de mas contextualizacion, recurrir a la carpeta `docs` con la guia paso por paso desde
la inicializacion en Neon.
