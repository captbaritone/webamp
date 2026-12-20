# Multi-stage Dockerfile for Webamp demo
# Builds the Vite production bundle and serves it with nginx

# ---- Build stage ----
FROM node:22-alpine AS builder

# Install build dependencies required by some native packages (e.g. optipng-bin)
RUN apk add --no-cache \
    zlib-dev \
    build-base \
    autoconf \
    automake \
    libtool \
    nasm \
    python3 \
    make \
    g++

# Enable corepack and install the exact pnpm version used by the project
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

WORKDIR /app

# Copy workspace configuration and lockfile first for better layer caching
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./

# Copy all packages (needed for workspace dependencies and patches)
COPY packages ./packages
COPY patches ./patches
COPY examples ./examples

# Copy remaining source files that might be needed
COPY . .

# Install dependencies (frozen lockfile for reproducibility)
RUN pnpm install --frozen-lockfile

# Build the demo (and its workspace dependencies via turbo)
RUN npx turbo build --filter=webamp-demo

# ---- Production stage ----
FROM nginx:alpine

# Copy built static files
COPY --from=builder /app/packages/webamp-demo/dist /usr/share/nginx/html

# Copy custom nginx configuration for SPA support and caching
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]