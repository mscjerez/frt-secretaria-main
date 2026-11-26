# syntax=docker/dockerfile:1
# Web de inscripciones (frontend) servida con nginx. Imagen multi-arquitectura (amd64 / arm64).
#   docker build --build-arg VITE_API_URL=https://api.mscjerez.es -t frt-secretaria-main .

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Origen de la API (vacío si nginx/proxy la sirve en el mismo dominio bajo /api).
ARG VITE_API_URL=""
ARG VITE_BASE_PATH="/"
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.inc /etc/nginx/conf.d/security-headers.inc
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO /dev/null http://127.0.0.1:8080/ || exit 1
