# dropbox-change-trigger

Dropboxの署名付き通知から、変更の差分取得が必要なアカウントを重複なく取り出します。 [公開募集](https://www.freelancer.com/projects/engineering-ajax/file-upload-system-with-connection)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

同じアカウントが2度届いても差分取得は1件に絞り、接続済みアカウントだけを処理します。

GETの検証時はchallengeをtext/plainとnosniffで返します。署名を検証したPOSTは、保存済みのカーソルで差分取得を行う処理へ渡します。 [公式仕様](https://www.dropbox.com/developers/reference/webhooks)

スニペットは `dropboxWebhook` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
