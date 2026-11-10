# onedrive-drive-delta

OneDriveとSharePointのdeltaを最後まで読み、更新・削除と次回のチェックポイントをまとめます。 [公開募集](https://www.upwork.com/freelance-jobs/apply/OneDrive-and-SharePoint-Sync-Support_~022111348590118366549/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

同じIDの更新と削除が別ページに届いたときは最後の削除を採用し、最終ページのdeltaLinkを保存候補にします。

graph.microsoft.com のHTTPS URLに限定します。fetch側はリダイレクトを禁止します。全ページ成功後、変更とチェックポイントを一緒に保存し、410の場合はプロバイダーの手順で再同期します。 [公式仕様](https://learn.microsoft.com/en-us/graph/api/driveitem-delta?view=graph-rest-1.0)

スニペットは `graphDriveDelta` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
