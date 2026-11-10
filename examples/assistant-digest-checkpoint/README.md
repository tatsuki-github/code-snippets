# assistant-digest-checkpoint

確定済みの取込連番区間から決定的な配信IDと出力順序を作ります。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

through以下のイベントが揃ったスナップショットを渡し、配信済み確認とチェックポイントの更新を原子的に記録します。 [公式仕様](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)

スニペットは `assistantDigestCheckpoint` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
