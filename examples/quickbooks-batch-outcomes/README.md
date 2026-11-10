# quickbooks-batch-outcomes

QuickBooks Onlineのバッチ応答を、送信時のbIdで照合して成功・Fault・結果不明に分けます。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Node-developer-complete-and-debug-invoice-automation-Microsoft-365-QuickBooks_~022115216744863699252/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

順不同のバッチ応答と一部の欠落を処理し、返却順に依存せず各操作を照合します。

1バッチ分を対象にします。成功済みの項目は再送せず、応答欠落・通信失敗は状態を照会してから再試行します。 [公式仕様](https://developer.intuit.com/app/developer/qbo/docs/learn/explore-the-quickbooks-online-api/batch)

スニペットは `quickbooksBatch` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
