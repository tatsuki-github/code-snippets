# wrangler.toml の使い方

1. プロジェクト直下へ配置し、`name` / `main` を実際の値に変更する。
2. `src/worker.ts` で `export default app;`（httpApp.ts の app）とする。
3. 秘密情報は `npx wrangler secret put JWT_SECRET` で登録する。
4. ローカル確認: `npx wrangler dev` / デプロイ: `npx wrangler deploy`
