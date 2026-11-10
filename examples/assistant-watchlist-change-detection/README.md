# assistant-watchlist-change-detection

監視項目ごとに観測履歴を保存し、一時的な欠落を待ってから変更を通知します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

取得自体に失敗した回は観測として取り込まず、観測時刻のCASで並行更新を管理します。 [公式仕様](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)

スニペットは `assistantWatchlistChanges` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
