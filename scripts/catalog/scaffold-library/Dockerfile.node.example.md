# Dockerfile.node の使い方

1. `Dockerfile` としてプロジェクト直下へ配置し、同時に `.dockerignore`（`node_modules` `.git` `.env*` `dist`）を作る。
2. `npm run build` が `dist/` を生成し、`dist/server.js` が起動点である前提。違う場合は `CMD` とコピー対象を修正する。
3. アプリに `/healthz` を実装する（nodeServer.ts + httpApp.ts の例を参照）。
4. 動作確認: `docker build -t app . && docker run --rm -p 3000:3000 app`
5. 本番依存が 1 つも無いプロジェクトでは `node_modules` が作られず `COPY --from=build .../node_modules` が失敗する。その場合は該当の 2 行（node_modules のコピー）を削除する。
6. 実際に `docker build` / 起動 / ヘルスチェック（healthy）/ 非 root / SIGTERM での停止まで確認済み（Node 22-alpine）。
