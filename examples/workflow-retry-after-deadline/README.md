# workflow-retry-after-deadline

一時障害で、外部サービスの再試行指定と実行全体の期限を両方守る時刻を求めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Business-Process-Automation-Expert-Needed-urgently-Agents-Workflows-issues_~022114784111314730693/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

自動再試行が許可された操作のHTTP応答が対象です。タイムアウトで結果が不明な書き込みは別の照合へ回します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.3)

スニペットは `workflowDeadlineRetry` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
