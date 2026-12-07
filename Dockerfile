# Linux amd64 test image. No runtime API keys or browser services required.
FROM node:22.19.0-bookworm-slim@sha256:cff78eb5aa1cf27dc2b6aeea9d31366415a43e9a9ea0ddec00d780b2b66fad0f
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund
COPY --chown=node:node . .
ENV CI=true NPM_CONFIG_OFFLINE=true
CMD ["npm", "run", "check"]
