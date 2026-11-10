# chat-token-quota-reservation

同時に走る生成のためトークンを先に予約し、実測値で一度だけ精算します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

各テナント・期間のクォータ行を原子的に更新します。通信結果が不明な予約はプロバイダーの実績照合まで解放しません。 [公式仕様](https://platform.claude.com/docs/en/build-with-claude/token-counting)

スニペットは `chatQuotaLease` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
