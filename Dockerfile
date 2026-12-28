# syntax=docker/dockerfile:1

# ==============================================================================
# Stage 1: Build static bundle on Rocky Linux 9.2
# ==============================================================================
FROM rockylinux:9.2 AS builder

WORKDIR /app

# Enable Node.js 20 LTS AppStream module and install build tools.
# Note: Rocky Linux 9.2 is a pinned point release. If your environment hits
# retired mirrorlists, switch repo URLs to https://dl.rockylinux.org/vault/rocky/9.2/
# (see README.md -> Troubleshooting).
RUN dnf -y module reset nodejs \
    && dnf -y module enable nodejs:20 \
    && dnf -y install nodejs \
    && dnf clean all

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY index.html metadata.json tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src

RUN npm run build

# ==============================================================================
# Stage 2: Serve offline static bundle via Nginx on Rocky Linux 9.2
# ==============================================================================
FROM rockylinux:9.2 AS runtime

LABEL org.opencontainers.image.title="PUML Studio" \
      org.opencontainers.image.description="Offline-first PlantUML diagram generator built with React and TypeScript" \
      org.opencontainers.image.base.name="rockylinux:9.2"

RUN dnf -y install nginx curl \
    && dnf clean all \
    && rm -rf /var/cache/dnf /usr/share/nginx/html/*

COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=builder /app/dist /usr/share/nginx/html

# Ensure non-root nginx user can read served files and write runtime temp files
RUN chown -R nginx:nginx /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8080/healthz || exit 1

USER nginx

CMD ["nginx", "-g", "daemon off;"]
