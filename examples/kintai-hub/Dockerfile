# syntax=docker/dockerfile:1
# Node.js アプリの本番用イメージ（マルチステージ・非 root・tini・ヘルスチェック）
# 本番ではベースイメージをダイジェスト（@sha256:...）で固定し、Dependabot で更新すること。

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
# PID 1 でシグナルを正しく扱い、ゾンビプロセスを回収する
RUN apk add --no-cache tini
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./
ENV SCHEMA_DIR=/app/dist/db DATABASE_PATH=/data/app.db DOCS_DIR=/data/documents BACKUP_DIR=/data/backup PUBLIC_DIR=/app/dist/public
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/server.js"]
