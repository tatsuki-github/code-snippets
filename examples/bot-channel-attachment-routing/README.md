# bot-channel-attachment-routing

チャネルのMIME・サイズ・件数制約で添付を分け、共有リンクが許可されない場合は手動確認に回します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/n8n-Agent-Automation-Builder-Long-Term-Partner-Per-Project-Pay_~022115893133876904343/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

リンクの発行はアクセス管理されたストレージ側で行います。ここでは実ファイルや公開URLを出力しません。 [公式仕様](https://chat-sdk.dev/docs)

スニペットは `botChannelAttachmentRouting` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
