# teams-request-notify

Microsoft Teams・Forms・Power Automateの公開募集から、申請を受け付けた後のTeams通知を切り出しました。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Microsoft-Teams-Forms-Power-Automate-and-Lists-Workflow-Expert_~022098108168271351289/)

Node.js 22以上で実行できます。架空の申請を使い、HTTP 202を返すローカルのモックで送信形式を確認します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

申請番号と概要をAdaptive Cardに表示します。入力されたMarkdown風の文面は文字列として表示し、詳細を開くボタンは設定済みのHTTPSオリジンだけを許可します。

実運用ではTeamsのWorkflowsでWebhookトリガー（認証設定がAnyone）を用意し、URLを秘密設定から読み込みます。対象チャネルでワークフロー実行とカード表示を確認してください。 [Microsoftの公式仕様](https://learn.microsoft.com/en-us/connectors/teams/#when-a-teams-webhook-request-is-received)

利用するスニペットは `teamsWorkflowCard` です。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
