# workflow-dead-letter-redrive

隔離時と一致するリビジョン、回数上限、原因コードを確認し、元ジョブを参照する新しい試行を作ります。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/n8n-Agent-Automation-Builder-Long-Term-Partner-Per-Project-Pay_~022115893133876904343/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

元のペイロードを表示せず、登録済みの参照から解決します。再投入IDの一意性と状態更新を永続側で保証します。 [公式仕様](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-configure-dead-letter-queue-redrive.html)

スニペットは `workflowDeadLetterRedrive` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
