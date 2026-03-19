# Build stage
FROM node:20-alpine AS builder

# Install pnpm via corepack
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN npm install -g corepack@latest && corepack enable

WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml ./
RUN corepack install

# Install all dependencies (including dev for build)
RUN pnpm install --frozen-lockfile

# Copy source code
COPY tsconfig.json ./
COPY src/ ./src/

# Build TypeScript
RUN pnpm run build

# Production stage — extends budtmo/docker-android with Node.js and MCP server
FROM budtmo/docker-android:emulator_14.0

# Switch to root for package installation
USER root

# Install Node.js 20 via NodeSource
RUN mkdir -p /var/lib/apt/lists/partial && \
    apt-get update && \
    apt-get install -y ca-certificates curl gnupg && \
    mkdir -p /etc/apt/keyrings && \
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg && \
    echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_20.x nodistro main" > /etc/apt/sources.list.d/nodesource.list && \
    apt-get update && \
    apt-get install -y nodejs && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy built files from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules

# Copy package.json, web UI, and config
COPY package.json ./
COPY web/ ./web/
COPY config.example.json ./config.json

# Append MCP server to the base image's supervisord config
COPY supervisord-mcp.conf /tmp/supervisord-mcp.conf
RUN cat /tmp/supervisord-mcp.conf >> /home/androidusr/docker-android/mixins/configs/process/supervisord-base.conf

# Ensure app directory is accessible by androidusr
RUN chown -R 1300:1301 /app

# Switch back to default user
USER 1300

# Expose ports: MCP server, noVNC, Appium
EXPOSE 9745 6080 4723

# Health check — allow 120s for emulator boot
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD curl -f http://localhost:9745/api/status || exit 1

# No CMD — base image entrypoint (supervisord) manages all processes
