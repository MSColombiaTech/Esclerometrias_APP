# syntax=docker/dockerfile:1
# Imagen de produccion: sirve la web (dist/) y la API (dist/server.cjs) desde un solo servicio.
# Cloud Run inyecta el puerto en PORT (por defecto 8080); server.ts lo lee.

# ---- build: compila la web con Vite y empaqueta el servidor con esbuild ----
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- runtime: solo dependencias de produccion + lo compilado ----
FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# Las migraciones viajan en la imagen para poder ejecutarlas con `npm run db:migrate` si se desea.
COPY migrations ./migrations
COPY scripts ./scripts
USER node
EXPOSE 8080
ENV PORT=8080
CMD ["node", "dist/server.cjs"]
