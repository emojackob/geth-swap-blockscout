FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3-minimal && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY deploy.mjs init-validator.mjs deploy-v3.mjs deploy-infinity.mjs ./
COPY rotate_log.py ./
COPY artifacts ./artifacts
CMD ["bash", "-o", "pipefail", "-c", "mkdir -p /logs /data && node deploy.mjs 2>&1 | python3 /app/rotate_log.py stream /logs/deploy.log"]
