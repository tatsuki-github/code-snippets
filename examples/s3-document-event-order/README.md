# s3-document-event-order

S3オブジェクト通知のURLエンコードされたキーを復元し、同一キー内の通知順序を比較します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/AWS-Engineer-Productionise-Document-Ingestion-Pipeline_~022107251590753364000/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

`+`を空白、`%2B`を文字としてのプラスに復号し、桁数が違う16進sequencerを比較します。

ObjectCreatedとObjectRemovedのイベントを対象にします。sequencerは同じバケット・同じキーでのみ比較します。最終採用値は永続ストアで原子的に更新します。 [公式仕様](https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-content-structure.html)

スニペットは `s3ObjectEvent` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
