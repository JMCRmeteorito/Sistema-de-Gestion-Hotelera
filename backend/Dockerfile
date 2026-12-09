# syntax=docker/dockerfile:1

# ---------- Etapa 1: dependencias completas (necesarias para compilar) ----------
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---------- Etapa 2: compilar TypeScript a JavaScript ----------
FROM deps AS build
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ---------- Etapa 3: solo dependencias de producción ----------
FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---------- Etapa 4: imagen final, mínima y sin privilegios ----------
FROM node:24-alpine AS runtime

# Metadatos de versión (el pipeline los pasa con --build-arg; ver issue #10).
ARG APP_VERSION=dev
ARG GIT_COMMIT=unknown
ENV NODE_ENV=production \
    PORT=3000 \
    APP_VERSION=${APP_VERSION} \
    GIT_COMMIT=${GIT_COMMIT}

WORKDIR /app

# El código queda como propiedad de root y de solo lectura para el usuario "node".
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./

# Usuario "node" (uid/gid 1000) que ya trae la imagen oficial: sin privilegios.
# Se usa el id numérico para que Kubernetes y otras plataformas puedan verificar que no es root.
USER 1000:1000

EXPOSE 3000

# Usa el propio Node (no requiere curl ni wget). start-period cubre las migraciones del primer arranque.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "dist/main"]
