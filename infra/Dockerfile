# syntax=docker/dockerfile:1
# Production image for the Pho-Thai v2 frontend (Vite + React static build served by nginx).
# Build context is the REPO ROOT:  docker build -f infra/Dockerfile -t pho-thai-frontend .

# ---- 1. build: install deps + produce static dist/ ----
FROM node:24-alpine AS build
WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./
# `npm run build` = tsc -b && vite build -> /app/dist
RUN npm run build

# ---- 2. runtime: nginx serving static files with SPA fallback ----
FROM nginx:stable-alpine AS runtime

COPY infra/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
