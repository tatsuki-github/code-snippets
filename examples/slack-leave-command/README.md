# slack-leave-command

Slack上での勤怠・休暇管理の公開募集から、権限別の休暇コマンドの受付を切り出しました。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Full-Stack-Developer-for-Attendance-Leave-Payroll-SaaS-Inside-Slack-and-Microsoft-Team_~022116939201557010724/)

Node.js 22以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

署名済みのフォームから利用者を確認し、サンプルのリーダーには承認待ち件数を本人だけに返します。サンプルの権限と件数はサーバー側の固定値です。 [公式仕様](https://docs.slack.dev/interactivity/implementing-slash-commands/)

処理は `slackCommand` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
