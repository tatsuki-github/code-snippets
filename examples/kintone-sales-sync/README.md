# kintone-sales-sync

外部SaaSとkintoneの営業データを連携する公開募集から、レコードの差分更新を切り出しました。 [募集要項](https://freelance.techcareer.jp/projects/detail/35274/)

Node.js 22以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

外部側の値と異なる文字列フィールドだけを、取得時のrevision付きで更新します。競合時は上書きせずに `conflict` を返します。 [公式仕様](https://kintone.dev/en/docs/kintone/rest-api/records/update-record/)

処理は `kintoneRevisionSync` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
