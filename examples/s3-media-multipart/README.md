# s3-media-multipart

S3互換ストレージの検証環境を作る公開募集から、大容量ファイルのマルチパートアップロードを切り出したダミー案件です。 [募集要項](https://www.freelancer.com/projects/devops/proof-concept-poc-test-environment)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルは12 MiBと200バイトのファイルを3パートに分けます。第2パート用のPUT URLを署名し、アップロード順と無関係に、パート番号順の完了リストを作ります。アップロード開始・完了・中止APIとUploadIdの永続化は利用先で実装します。 [公式仕様](https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html)

変換・検証を `s3Multipart` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
