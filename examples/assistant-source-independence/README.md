# assistant-source-independence

登録済みの配信元と編集主体を照合し、同じ主体による転載を1票にまとめます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

独立性は運用側で確認した配信元・編集主体の台帳で管理します。URLや候補のURLホストだけで独立性を判断しません。 [公式仕様](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)

スニペットは `assistantSourceIndependence` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
