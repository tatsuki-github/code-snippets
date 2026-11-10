# github-pr-review-intake

GitHubでPRレビューを自動化する公開募集から、署名付きWebhookでレビュー対象を受け付ける部分を切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/DevOps-Code-Review-Engineer-LLM-Review-Pipelines-Auto-Triage_~022112941648556449817/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

同一リポジトリから許可ブランチに向く非ドラフトPRを受け付けます。サンプルでは同じ配送IDの再送1件と、フォークからのPR1件を区別します。CLIの検証範囲はレビュー候補の受付までです。 [公式仕様](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)

変換・検証を `githubPrWebhook` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
