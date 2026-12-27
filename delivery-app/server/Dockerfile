# Elak (إلك) API server — simple single-stage image for a small pilot deployment.
# No secrets are baked in here; JWT_SECRET/DB_PATH/etc. must be supplied at
# runtime (see server/DEPLOY.md section 1). This image is NOT pushed/deployed
# by any agent — build/run it yourself when you're ready, per SPEC_PALESTINE.md
# ("no deploys, no accounts, no external requests").
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Dependencies first so `npm ci` is cached across code-only rebuilds.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY scripts ./scripts

# Default DB_PATH points inside this directory; mount a persistent volume
# here in production (see docker-compose.yml / fly.toml) or every redeploy
# loses all data. Owned by the unprivileged `node` user the image already
# ships with, so the server does not run as root.
RUN mkdir -p /data/elak && chown -R node:node /data/elak /app
USER node

ENV DB_PATH=/data/elak/data.sqlite
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1

CMD ["node", "--disable-warning=ExperimentalWarning", "src/index.js"]
